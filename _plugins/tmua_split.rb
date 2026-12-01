# frozen_string_literal: true

# Split the large TMUA & ESAT notes page at build time.
#
# The checked-in source remains a single editable notes file (and the existing
# content-protection tests still inspect that source), but the generated site
# serves a small chapter landing page and one page per chapter.  Each chapter
# page carries only its own problem-panel data, so opening the notes no longer
# parses a multi-megabyte HTML document and its MathML all at once.

require "cgi"
require "json"

module Academic
  class TmuaSplitGenerator < Jekyll::Generator
    priority :high
    safe true

    CHAPTER_RE = /<div class="chapter" id="([^"]+)">/.freeze
    TITLE_RE = /<h2[^>]*>([\s\S]*?)<\/h2>/m.freeze
    PROBLEMS_RE = /const PROBLEMS = (.*?);\r?\nconst IMGMAP/m.freeze
    IMGMAP_RE = /const IMGMAP = (.*?);\r?\nconst FIGURE_SIZES/m.freeze
    SCRIPT_RE = /<script>\s*(const PROBLEMS[\s\S]*?)<\/script>/m.freeze
    PANEL_RE = /<dialog id="panel"[\s\S]*?<\/dialog>/m.freeze
    FOOTER_RE = /<footer class="notes-credit">[\s\S]*?<\/footer>/m.freeze

    def generate(site)
      page = site.pages.find { |candidate| candidate.path == "admissions/tmua-esat/index.html" }
      return unless page

      content = page.content.to_s
      main_html = content[%r{<main\b[^>]*>([\s\S]*?)</main>}m, 1]
      script = content[SCRIPT_RE, 1]
      panel = content[PANEL_RE]
      footer = content[FOOTER_RE]
      return unless main_html && script && panel && footer

      problems = JSON.parse(content[PROBLEMS_RE, 1])
      imagenames = JSON.parse(content[IMGMAP_RE, 1])

      chapters = extract_chapters(main_html)
      return if chapters.length < 2

      page.content = landing_content(chapters, page, site)

      chapters.each do |chapter|
        next if chapter[:slug] == "intro"

        chapter_content = chapter[:body]
        chapter_problems = problems.select { |key, _| key.start_with?("#{chapter[:problem_prefix]}-") }
        chapter_script = script.sub(PROBLEMS_RE) { "const PROBLEMS = #{JSON.generate(chapter_problems)};\nconst IMGMAP" }
        chapter_script = chapter_script.sub(IMGMAP_RE) { "const IMGMAP = #{JSON.generate(imagenames)};\nconst FIGURE_SIZES" }

        page_data = page.data.dup
        page_data["permalink"] = "#{chapter[:url]}"
        page_data["title"] = chapter[:title]
        page_data["description"] = page.data["description"]
        page_data["breadcrumb_skip_parent"] = "admissions"

        chapter_page = Jekyll::PageWithoutAFile.new(site, site.source, "admissions/tmua-esat", "#{chapter[:slug]}.html")
        chapter_page.data = page_data
        chapter_page.content = "<main>#{chapter_content}</main>\n#{panel}\n#{footer}\n<script>#{chapter_script}</script>\n"
        site.pages << chapter_page
      end

      # The landing page only embeds the introduction prose (no MathML/TeX) and
      # chapter cards, so it should not request MathJax or its font preloads.
      # Flag it explicitly after the chapter pages are duplicated so they keep
      # the original page data (and therefore keep loading MathJax).
      page.data["tmua_landing"] = true
    end

    private

    def extract_chapters(main_html)
      starts = []
      main_html.scan(CHAPTER_RE) do
        starts << { slug: Regexp.last_match(1), start: Regexp.last_match.begin(0) }
      end
      starts.each_with_index.map do |chapter, index|
        finish = starts[index + 1] ? starts[index + 1][:start] : main_html.length
        body = main_html[chapter[:start]...finish]
        title = body[TITLE_RE, 1].to_s.gsub(/<[^>]+>/, " ").gsub(/\s+/, " ").strip
        title = CGI.unescapeHTML(title)
        slug = chapter[:slug]
        {
          slug: slug,
          prefix: slug.start_with?("mm") ? "mm" : slug.start_with?("m") ? "m" : slug.start_with?("p") ? "p" : "other",
          problem_prefix: slug.split("_").first,
          title: title.empty? ? chapter[:slug] : title,
          body: body,
          url: "/admissions/tmua-esat/#{chapter[:slug]}/"
        }
      end
    end

    def landing_content(chapters, page, site)
      intro = chapters.find { |chapter| chapter[:slug] == "intro" }
      groups = [
        ["m", "TMUA / ESAT · Mathematics 2"],
        ["mm", "ESAT · Mathematics 1"],
        ["p", "ESAT · Physics"]
      ]
      cards = groups.map do |prefix, label|
        group_chapters = chapters.select { |chapter| chapter[:prefix] == prefix && chapter[:slug] != "intro" }
        next if group_chapters.empty?

        links = group_chapters.map do |chapter|
          href = "#{site.config['baseurl']}#{chapter[:url]}"
          %(<a class="tmua-chapter-card" href="#{href}"><span class="tmua-chapter-card-label">#{CGI.escapeHTML(chapter[:slug].split("_").first.upcase)}</span><span class="tmua-chapter-card-title">#{CGI.escapeHTML(chapter[:title])}</span></a>)
        end.join
        %(<section class="tmua-chapter-group" aria-labelledby="tmua-chapter-group-#{prefix}"><h3 id="tmua-chapter-group-#{prefix}">#{CGI.escapeHTML(label)}</h3><div class="tmua-chapter-grid">#{links}</div></section>)
      end.compact.join

      redirect_map = chapters.reject { |chapter| chapter[:slug] == "intro" }.to_h { |chapter| [chapter[:slug], chapter[:url]] }
      redirect_json = JSON.generate(redirect_map)

      <<~HTML
        <main>
          #{intro ? intro[:body] : ""}
          <section class="tmua-chapter-index" aria-labelledby="tmua-chapter-index-title">
            <h2 id="tmua-chapter-index-title">章节目录</h2>
            <p class="tmua-chapter-intro">页面已按章节拆分，选择一个章节开始阅读；旧的 <code>#章节id</code> 链接会自动跳转到对应章节。</p>
            #{cards}
          </section>
        </main>
        <script>
          (function () {
            var chapters = #{redirect_json};
            var id = decodeURIComponent((location.hash || "").slice(1));
            if (id && chapters[id]) {
              location.replace(chapters[id] + location.hash);
              return;
            }
            document.addEventListener('DOMContentLoaded', function () {
              if (typeof generateTOC === 'function') generateTOC();
            });
          })();
        </script>
      HTML
    end
  end
end
