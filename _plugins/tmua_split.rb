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

      page.content = landing_content(chapters, site)

      chapters.each do |chapter|
        next if chapter[:slug] == "intro"

        chapter_problems = problems.select { |key, _| key.start_with?("#{chapter[:problem_prefix]}-") }
        chapter_content = readable_chapter(chapter[:body], chapter_problems, imagenames, site.data.fetch("tmua_figure_sizes"))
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

    # Keep the supplied notes intact. Only figures in the lesson itself can
    # load immediately. The problem panel still resolves its own images on demand.
    def readable_chapter(body, problems, images, sizes)
      practice = problems.values.any? { |problem| problem["kind"] == "exercise" }
      hint = practice ? "练习请先作答，再分别展开过程和答案" : "选择例题查看过程和答案"
      body.gsub("点击题目，在右侧查看解题过程与答案", hint).gsub(/<img data-fig="([^"]+)"/) do
        key = Regexp.last_match(1)
        width, height = sizes.fetch(key)
        # Match the 420 px maximum used by hydrateImgs and tmua-notes.css.
        scale = [1.0, 420.0 / height].min
        %(<img src="#{CGI.escapeHTML(images.fetch(key))}" width="#{(width * scale).round}" height="#{(height * scale).round}" decoding="async")
      end
    end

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

    def landing_content(chapters, site)
      # The imported text refers to a control on the former single-page notes.
      intro = chapters.find { |chapter| chapter[:slug] == "intro" }
      intro_html = intro ? intro[:body].sub("点击页面上方的切换按钮", "进入章节后，点击页首的切换按钮") : ""
      intro_html = intro_html.sub(
        "每章末尾的「本章题目」收录了原书的例题与练习；点击题目即可在右侧面板查看解题过程与答案，题目所依赖的图也已一并收录。",
        "在章末的「本章题目」中选择题目。例题可连同解答一起阅读。做练习时，请先独立作答，再分别展开过程和答案。"
      )
      groups = [
        ["m", "ESAT Mathematics 1 · 基础", "M1–M7 是所有 ESAT 模块的数学基础。"],
        ["mm", "TMUA Paper 1 / ESAT Mathematics 2 · 扩展", "备考 ESAT Mathematics 2 时，除了 MM1–MM8，还要掌握上面的 M1–M7。"],
        ["p", "ESAT Physics · 物理", "物理模块考查 P1–P7，也会用到 M1–M7 的数学知识。"]
      ]
      cards = groups.map do |prefix, label, note|
        group_chapters = chapters.select { |chapter| chapter[:prefix] == prefix && chapter[:slug] != "intro" }
        next if group_chapters.empty?

        links = group_chapters.map do |chapter|
          href = "#{site.config['baseurl']}#{chapter[:url]}"
          code = chapter[:problem_prefix].upcase
          title = chapter[:title].delete_prefix("#{code}.").strip
          <<~HTML
            <a class="tmua-chapter-card" href="#{href}">
              <span class="tmua-chapter-card-label">#{CGI.escapeHTML(code)}</span>
              <span class="tmua-chapter-card-title">#{CGI.escapeHTML(title)}</span>
            </a>
          HTML
        end.join
        <<~HTML
          <section class="tmua-chapter-group" aria-labelledby="tmua-chapter-group-#{prefix}">
            <h3 id="tmua-chapter-group-#{prefix}">#{CGI.escapeHTML(label)}</h3>
            <p class="tmua-chapter-intro">#{CGI.escapeHTML(note)}</p>
            <div class="tmua-chapter-grid">#{links}</div>
          </section>
        HTML
      end.compact.join

      redirect_map = chapters.reject { |chapter| chapter[:slug] == "intro" }.to_h { |chapter| [chapter[:slug], chapter[:url]] }
      redirect_json = JSON.generate(redirect_map)

      <<~HTML
        <main>
          #{intro_html}
          <section class="tmua-chapter-index" aria-labelledby="tmua-chapter-index-title">
            <h2 id="tmua-chapter-index-title">章节目录</h2>
            <p class="tmua-chapter-intro">按报考模块选择章节。编号对应 UAT-UK 的<a href="https://uat-wp.s3.eu-west-2.amazonaws.com/wp-content/uploads/2024/05/03165424/ESAT_Content_Specification.pdf#page=3">ESAT 考纲</a>和<a href="https://uat-wp.s3.eu-west-2.amazonaws.com/wp-content/uploads/2026/06/30103537/Notes_on_Mathematics_-for_TMUA_and_ESAT_M2.pdf#page=2">数学备考指南</a>。</p>
            #{cards}
          </section>
        </main>
        <script>
          (function () {
            var chapters = #{redirect_json};
            var id = (location.hash || "").slice(1);
            try { id = decodeURIComponent(id); } catch { id = ""; }
            // Old single-page links could target either edition of a chapter.
            var chapter = id.replace(/_[fc]$/, "");
            if (Object.prototype.hasOwnProperty.call(chapters, chapter)) {
              location.replace(chapters[chapter] + (location.search || "") + location.hash);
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
