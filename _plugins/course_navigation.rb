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

  def self.connect(index, pages)
    course = index.data.fetch("course_index")
    routes(index, pages).each do |unit, lessons|
      course["url"] ||= lessons.first.fetch("url")
      lessons.each_with_index do |item, i|
        page = pages.fetch(item.fetch("url"))
        raise "Duplicate lesson in course routes: #{page.url}" if page.data["lesson_nav"]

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
