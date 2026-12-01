# frozen_string_literal: true

require "digest"

# Layouts need the cache key before the first page renders. Render the shared
# script once, after generators have added their pages, and hash the bytes served.
Jekyll::Hooks.register :site, :pre_render do |site, payload|
  asset = site.pages.find { |page| page.relative_path == "assets/js/site-language.js" }
  next unless asset

  template = site.liquid_renderer.file(asset.path).parse(asset.content)
  asset.content = template.render!(payload, :registers => { :site => site, :page => asset.to_liquid })
  asset.data["render_with_liquid"] = false
  site.data["site_language_version"] = Digest::SHA256.hexdigest(asset.content)[0, 16]
end
