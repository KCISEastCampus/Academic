# frozen_string_literal: true

require "digest"

# Layouts need the cache key before the first page renders. Render the shared
# script once, after generators have added their pages, and hash the bytes served.
Jekyll::Hooks.register :site, :pre_render do |site, payload|
  # Keep the HTML and the shared UI assets in sync when the CDN caches them separately.
  frontend_paths = %w[
    assets/css/variables.css
    assets/css/contributors.css
    assets/css/style.css
    assets/css/home.css
    assets/css/subject.css
    assets/css/ph03-practice.css
    assets/css/reading.css
    assets/css/course-navigation.css
    assets/css/tmua-notes.css
    assets/css/exam-timetable.css
    assets/css/student_council.css
    assets/js/forum.js
    assets/js/council-portal.js
    assets/js/search.js
    assets/js/interactive_effects.js
    assets/js/toc_generator.js
    assets/js/image_modal.js
    assets/js/table_wrapper.js
    assets/js/image_lazy_load.js
    assets/js/tmua-math.js
    assets/js/exam_timetable.js
  ]
  site.data["frontend_asset_versions"] = frontend_paths.to_h do |path|
    [path, Digest::SHA256.file(File.join(site.source, path)).hexdigest[0, 16]]
  end

  asset = site.pages.find { |page| page.relative_path == "assets/js/site-language.js" }
  next unless asset

  template = site.liquid_renderer.file(asset.path).parse(asset.content)
  asset.content = template.render!(payload, :registers => { :site => site, :page => asset.to_liquid })
  asset.data["render_with_liquid"] = false
  site.data["site_language_version"] = Digest::SHA256.hexdigest(asset.content)[0, 16]
end
