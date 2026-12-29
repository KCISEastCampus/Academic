# frozen_string_literal: true

# The numbered lists in the course index own the sequence. Supplementary
# links (prerequisites, older notes, formula sheets) stay outside that route.
module AcademicCourses
  LIST = /^\{:\s*\.course-lessons\b([^\n]*)\}/
  ROW = /^(\d+\.\s+(?:<span id="[^"]+"><\/span>)*(?:\*\*)?\[.+?\]\()([^)\s]+)(\))/

  def self.routes(index, pages)
    groups = Hash.new { |hash, name| hash[name] = [] }
    index.content = index.content.split(/(\r?\n[ \t]*\r?\n)/).map do |block|
      attrs = block[LIST, 1]
      next block unless attrs

      unit = attrs[/data-unit="([^"]+)"/, 1]
      lessons = groups[unit]
      offset = lessons.length
      marked = block.gsub(ROW) do
        before, href, after = Regexp.last_match.captures
        path = href.start_with?("/") ? href : index.url + href
        path = path.split("#").first.chomp("/") + "/"
        lesson = pages.fetch(path) { raise "#{index.url}: missing lesson #{href}" }
        raise "#{index.url}: lesson outside course: #{href}" unless path.start_with?(index.url)

        anchor = "lesson-#{path.split('/').last}"
        lessons << { "title" => lesson.data["title"], "url" => path, "anchor" => anchor }
        "#{before}#{href}#{after}{: ##{anchor}}"
      end
      count = block.lines.count { |line| line.match?(/^\d+\./) }
      raise "#{index.url}: expected a lesson link on each row" if count.zero? || count != lessons.length - offset

      offset.zero? ? marked : marked.sub(LIST) { |tag| tag.sub("}", " start=\"#{offset + 1}\"}") }
    end.join
    groups
  end

  # Use the same landing pages for search and timetable links. A blank
  # anchor denotes a dedicated unit page. English-only notes stay in English.
  def self.unit_directory(site, pages)
    directory = { "en" => {}, "zh-CN" => {} }
    site.data.fetch("subjects").fetch("alevel").each do |subject|
      next unless subject["units"]

      path = subject.fetch("path").chomp("/") + "/"
      directory.each do |lang, entries|
        index = pages.fetch(lang == "en" ? path : "/zh#{path}") { pages.fetch(path) }
        index.data["study_units"] = subject["units"]
        index.data["search_unit"] = subject["units"].keys.first if subject["units"].length == 1
        subject["units"].each do |code, anchor|
          raise "Duplicate study unit: #{code}" if entries.key?(code)

          scope = subject[lang == "en" ? "scope" : "scope_zh"]
          scope = nil if subject["scope_unit"] && code != subject["scope_unit"]
          entries[code] = {
            "url" => anchor.empty? ? index.url : "#{index.url}##{anchor}",
            "title" => index.data.fetch("title"),
            "lang" => index.data["lang"] || "en",
            "scope" => scope
          }.compact
        end
      end
    end
    directory
  end

  def self.connect(index, pages)
    course = index.data.fetch("course_index")
    routes(index, pages).each do |unit, lessons|
      course["url"] ||= lessons.first.fetch("url")
      # AS Chemistry has one continuous teaching sequence across two
      # papers. A lesson anchor can start a new search unit without renumbering.
      units = index.data["study_units"] || {}
      search_unit = unit || units.keys.first
      lessons.each_with_index do |item, i|
        search_unit = units.key(item["anchor"]) || search_unit
        page = pages.fetch(item.fetch("url"))
        raise "Duplicate lesson in course routes: #{page.url}" if page.data["lesson_nav"]

        page.data["search_unit"] = search_unit
        page.data["lesson_nav"] = {
          "home" => "#{index.url}##{item['anchor']}", "unit" => unit,
          "number" => i + 1, "total" => lessons.length,
          "previous" => i.positive? ? lessons[i - 1] : nil, "next" => lessons[i + 1]
        }
      end
    end
    raise "#{index.url}: missing starting point" unless course["url"]
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  pages = site.pages.select { |p| p.data["layout"] == "subjects" }.to_h { |p| [p.url, p] }
  site.data["study_units"] = AcademicCourses.unit_directory(site, pages)
  pages.each_value { |p| AcademicCourses.connect(p, pages) if p.data["course_index"] }
  pages.each_value do |page|
    next if page.data["course_index"] || page.data["lesson_nav"]

    # Revision and prerequisite pages return to the course without receiving
    # a lesson number or becoming a compulsory stop in the sequence.
    parent = pages[page.url.chomp("/").rpartition("/").first + "/"]
    next unless parent&.data&.key?("course_index")

    page.data["lesson_nav"] = { "home" => parent.url, "first_lesson" => parent.data["course_index"]["url"] }
  end
end
