# frozen_string_literal: true

# Build-time image dimension injection.
#
# After a page/document has been rendered (layout included), every <img> whose
# `src` points at a local site file gets its intrinsic `width` and `height`
# attributes injected when they are not already declared.  Declaring the
# the intrinsic size reserves the correct aspect-ratio box before the image
# loads, which prevents layout shift, while CSS such as `max-width: 90%` and
# `height: auto` keeps the existing responsive behaviour.
#
# Supported formats: PNG, JPEG, GIF, WebP, SVG (width/height or viewBox) and
# ICO.  External URLs, protocol-relative URLs and data URIs are left untouched.
# Dimensions are cached per build so repeated images cost a single read.

require "rexml/document"

module Academic
  module ImageDimensions
    IMG_TAG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/i
    # Script/style bodies and HTML comments may contain <img> markup as text
    # (for example JS templates used by the TMUA notes page); never rewrite it.
    SKIP_BLOCK = /<(?:script|style)\b[^>]*>.*?<\/(?:script|style)\s*>|<!--.*?-->/im

    WIDTH_ATTR = /(?<![-\w])width\s*=/i
    HEIGHT_ATTR = /(?<![-\w])height\s*=/i
    SRC_ATTR = /(?<![-\w])src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i

    # Unit conversion to CSS pixels for absolute SVG lengths.
    SVG_UNITS = {
      "px" => 1.0,
      "pt" => 96.0 / 72.0,
      "pc" => 16.0,
      "mm" => 96.0 / 25.4,
      "cm" => 96.0 / 2.54,
      "in" => 96.0
    }.freeze

    class << self
      def reset(site)
        @site = site
        @cache = {}
        @stats = Hash.new(0)
      end

      def process(item)
        output = item.output
        return unless output.is_a?(String) && output.include?("<img")

        site = item.site || @site
        return unless site

        page_url = item.respond_to?(:url) ? item.url.to_s : "/"
        page_url = "/" if page_url.empty?
        baseurl = site.config["baseurl"].to_s
        source = site.source

        changed = false
        new_output = transform_html(output, page_url, source, baseurl) do |tag, new_tag|
          if new_tag != tag
            @stats[:injected] += 1
            changed = true
          end
          new_tag
        end

        item.output = new_output if changed
      rescue StandardError => e
        @stats[:errors] += 1 if @stats
        label = item.respond_to?(:path) && item.path ? item.path : "(unknown)"
        Jekyll.logger.warn("ImageDimensions:", "skipped #{label}: #{e.class}: #{e.message}")
      end

      def log_summary
        return unless @stats&.any?

        Jekyll.logger.info(
          "ImageDimensions:",
          "#{@stats[:injected]} img tag(s) given intrinsic width/height; " \
          "#{@stats[:skipped_existing]} already declared; " \
          "#{@stats[:skipped_external]} external/data URI; " \
          "#{@stats[:missing_file]} missing source file; " \
          "#{@stats[:unsupported]} unsupported format; " \
          "#{@stats[:errors]} error(s)"
        )
      end

      private

      def transform_html(html, page_url, source, baseurl)
        result = +""
        last = 0
        html.scan(SKIP_BLOCK) do
          match = Regexp.last_match
          result << transform_segment(html[last...match.begin(0)], page_url, source, baseurl) { |t, n| yield t, n }
          result << match[0]
          last = match.end(0)
        end
        result << transform_segment(html[last..] || "", page_url, source, baseurl) { |t, n| yield t, n }
        result
      end

      def transform_segment(segment, page_url, source, baseurl)
        segment.gsub(IMG_TAG) do |tag|
          new_tag = process_tag(tag, page_url, source, baseurl)
          new_tag = tag if new_tag.nil?
          yield tag, new_tag if block_given?
          new_tag
        end
      end

      def process_tag(tag, page_url, source, baseurl)
        has_width = WIDTH_ATTR.match?(tag)
        has_height = HEIGHT_ATTR.match?(tag)
        if has_width && has_height
          @stats[:skipped_existing] += 1
          return tag
        end

        src = attribute(tag, SRC_ATTR)
        return tag if src.nil? || src.empty?
        return tag if src.start_with?("data:", "mailto:", "tel:", "javascript:")
        return tag if src.start_with?("//") || src.match?(%r{\A[a-z][a-z0-9+.-]*://}i)

        asset_path = resolve_asset_path(src, page_url, baseurl)
        unless asset_path
          @stats[:skipped_external] += 1
          return tag
        end

        file_path = File.join(source, asset_path)
        unless File.file?(file_path)
          @stats[:missing_file] += 1
          Jekyll.logger.debug("ImageDimensions:", "missing asset for #{src} -> #{asset_path}")
          return tag
        end

        dims = dimensions_for(file_path)
        unless dims
          @stats[:unsupported] += 1
          return tag
        end

        intrinsic_width, intrinsic_height = dims
        width_value = intrinsic_width
        height_value = intrinsic_height

        if has_width
          declared = numeric_attribute(tag, "width")
          return tag unless declared

          height_value = (declared * intrinsic_height.to_f / intrinsic_width).round
        elsif has_height
          declared = numeric_attribute(tag, "height")
          return tag unless declared

          width_value = (declared * intrinsic_width.to_f / intrinsic_height).round
        end

        return tag if width_value.to_i <= 0 || height_value.to_i <= 0

        inject_dimensions(tag, has_width ? nil : width_value, has_height ? nil : height_value)
      end

      # Turn a src into a site-root-relative URL path, or nil when it is not a
      # local site reference (external, protocol-relative or data URI).
      def resolve_asset_path(src, page_url, baseurl)
        raw = src.strip.gsub("&amp;", "&")
        raw = raw.split("#", 2).first.to_s.split("?", 2).first.to_s
        return nil if raw.empty?
        return nil if raw.start_with?("//") || raw.match?(%r{\A[a-z][a-z0-9+.-]*:}i)

        decoded = decode_uri_path(raw)
        if decoded.start_with?("/")
          path = decoded
          unless baseurl.empty?
            prefix = baseurl.chomp("/")
            path = path[prefix.length..] if path == prefix || path.start_with?("#{prefix}/")
          end
        else
          base = page_url.end_with?("/") ? page_url : File.dirname(page_url)
          base = "/" if base.empty? || base == "."
          path = normalize_url_path("#{base}/#{decoded}")
        end

        path.start_with?("/") ? path : nil
      end

      def decode_uri_path(path)
        URI::DEFAULT_PARSER.unescape(path)
      rescue StandardError
        path
      end

      def normalize_url_path(path)
        parts = []
        path.split("/").each do |segment|
          next if segment.empty? || segment == "."

          if segment == ".."
            parts.pop
          else
            parts << segment
          end
        end
        "/#{parts.join('/')}"
      end

      def attribute(tag, regex)
        match = tag.match(regex)
        return nil unless match

        match[1] || match[2] || match[3]
      end

      def numeric_attribute(tag, name)
        value = attribute(tag, /(?<![-\w])#{name}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i)
        return nil unless value

        text = value.strip
        return nil unless text.match?(/\A\d+(?:\.\d+)?(?:px)?\z/i)

        number = text.to_f
        number.positive? ? number : nil
      end

      def inject_dimensions(tag, width, height)
        additions = +""
        additions << %( width="#{width}") if width
        additions << %( height="#{height}") if height
        return tag if additions.empty?

        if tag.match?(%r{/>\s*\z})
          tag.sub(%r{\s*/>\s*\z}) { "#{additions} />" }
        else
          tag.sub(/\s*>\s*\z/) { "#{additions}>" }
        end
      end

      def dimensions_for(path)
        absolute = File.expand_path(path)
        return @cache[absolute] if @cache.key?(absolute)

        @cache[absolute] = read_dimensions(path)
      end

      def read_dimensions(path)
        data = File.binread(path)
        return nil if data.nil? || data.empty?

        if data.start_with?("\x89PNG\r\n\x1A\n".b)
          png_dimensions(data)
        elsif data.start_with?("\xFF\xD8".b)
          jpeg_dimensions(data)
        elsif data.start_with?("GIF87a".b) || data.start_with?("GIF89a".b)
          gif_dimensions(data)
        elsif data.start_with?("RIFF".b) && data.byteslice(8, 4) == "WEBP".b
          webp_dimensions(data)
        elsif svg_file?(path, data)
          svg_dimensions(path, data)
        elsif data.start_with?("\x00\x00\x01\x00".b)
          ico_dimensions(data)
        end
      rescue StandardError
        nil
      end

      def png_dimensions(data)
        return nil if data.bytesize < 24

        width, height = data.byteslice(16, 8).unpack("NN")
        [width, height] if width&.positive? && height&.positive?
      end

      def gif_dimensions(data)
        return nil if data.bytesize < 10

        width, height = data.byteslice(6, 4).unpack("vv")
        [width, height] if width&.positive? && height&.positive?
      end

      def jpeg_dimensions(data)
        index = 2
        length = data.bytesize
        while index < length - 1
          index += 1 while index < length && data.getbyte(index) != 0xFF
          index += 1 while index < length && data.getbyte(index) == 0xFF
          marker = data.getbyte(index)
          index += 1
          next if marker.nil? || marker == 0xD8 || marker == 0xD9 || (0xD0..0xD7).cover?(marker)

          break if index + 1 >= length

          segment_length = data.byteslice(index, 2).unpack1("n")
          break if segment_length.nil? || segment_length < 2

          if (0xC0..0xCF).cover?(marker) && ![0xC4, 0xC8, 0xCC].include?(marker)
            return nil if index + 6 >= length

            height = data.byteslice(index + 3, 2).unpack1("n")
            width = data.byteslice(index + 5, 2).unpack1("n")
            return [width, height] if width.positive? && height.positive?

            return nil
          end

          index += segment_length
        end
        nil
      end

      def webp_dimensions(data)
        chunk = data.byteslice(12, 4)
        case chunk
        when "VP8X".b
          return nil if data.bytesize < 30

          width = little_endian_24(data.byteslice(24, 3)) + 1
          height = little_endian_24(data.byteslice(27, 3)) + 1
          [width, height] if width.positive? && height.positive?
        when "VP8 ".b
          return nil if data.bytesize < 30
          return nil unless data.byteslice(23, 3) == "\x9D\x01\x2A".b

          width = data.byteslice(26, 2).unpack1("v") & 0x3FFF
          height = data.byteslice(28, 2).unpack1("v") & 0x3FFF
          [width, height] if width.positive? && height.positive?
        when "VP8L".b
          return nil if data.bytesize < 25
          return nil unless data.getbyte(20) == 0x2F

          bits = data.byteslice(21, 4).unpack1("V")
          width = (bits & 0x3FFF) + 1
          height = ((bits >> 14) & 0x3FFF) + 1
          [width, height]
        end
      end

      def little_endian_24(bytes)
        return 0 unless bytes && bytes.bytesize == 3

        b0, b1, b2 = bytes.unpack("C3")
        b0 | (b1 << 8) | (b2 << 16)
      end

      def ico_dimensions(data)
        return nil if data.bytesize < 8

        width = data.getbyte(6)
        height = data.getbyte(7)
        width = 256 if width.zero?
        height = 256 if height.zero?
        [width, height] if width.positive? && height.positive?
      end

      def svg_file?(path, data)
        return true if File.extname(path).casecmp(".svg").zero?

        head = data.byteslice(0, 512).to_s
        head.match?(/<svg\b/i)
      end

      def svg_dimensions(path, data)
        text = data.dup.force_encoding(Encoding::UTF_8)
        text = text.scrub("") unless text.valid_encoding?
        attributes = svg_root_attributes(text)
        return nil if attributes.empty?

        width = parse_svg_length(attributes["width"])
        height = parse_svg_length(attributes["height"])
        view_box = parse_view_box(attributes["viewBox"] || attributes["viewbox"])

        if width && height
          return [width.round, height.round]
        end

        if view_box && view_box[2].positive? && view_box[3].positive?
          view_width = view_box[2]
          view_height = view_box[3]
          if width
            return [width.round, (width * view_height / view_width).round]
          elsif height
            return [(height * view_width / view_height).round, height.round]
          else
            return [view_width.round, view_height.round]
          end
        end

        nil
      rescue StandardError
        nil
      end

      def svg_root_attributes(text)
        document = REXML::Document.new(text)
        root = document.root
        return {} unless root && root.name.to_s.casecmp("svg").zero?

        root.attributes.each_attribute.to_h { |attr| [attr.name, attr.value] }
      rescue StandardError
        match = text.match(/<svg\b((?:[^>"']|"[^"]*"|'[^']*')*)>/i)
        return {} unless match

        attributes = {}
        match[1].scan(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/) do |name, double, single|
          attributes[name] = double || single
        end
        attributes
      end

      def parse_svg_length(value)
        return nil if value.nil?

        match = value.strip.match(/\A([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(px|pt|pc|mm|cm|in)?\z/i)
        return nil unless match

        number = match[1].to_f
        unit = (match[2] || "px").downcase
        return nil unless number.positive?

        number * SVG_UNITS.fetch(unit, 1.0)
      end

      def parse_view_box(value)
        return nil if value.nil?

        numbers = value.strip.split(/[\s,]+/).map do |part|
          Float(part)
        rescue ArgumentError
          nil
        end
        return nil if numbers.size != 4 || numbers.any?(&:nil?)

        numbers
      end
    end
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  Academic::ImageDimensions.reset(site)
end

Jekyll::Hooks.register :site, :post_write do |_site|
  Academic::ImageDimensions.log_summary
end

Jekyll::Hooks.register :pages, :post_render do |page|
  Academic::ImageDimensions.process(page)
end

Jekyll::Hooks.register :documents, :post_render do |document|
  Academic::ImageDimensions.process(document)
end
