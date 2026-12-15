# frozen_string_literal: true

# Lessons give matching sections stable IDs and introduce vocabulary as
# **中文（English）**. Keep those definitions ahead of mentions in exercises.
module AcademicSearch
  def self.sections(page)
    sections = {}
    current = nil
    page.content.each_line do |line|
      if line.start_with?("## ")
        heading = line.match(/^## (.+?)\s+\{#([\w-]+)\}\s*$/)
        current = nil
        next unless heading

        title, id = heading.captures
        current = sections[id] = { "title" => title, "terms" => [] }
        code = title[/\A[A-Z]{2}\d{2}\b/]
        current["terms"] << [code] if code
      elsif current
        line.scan(/\*\*([\p{Han}]{2,16})（([a-zA-Z][-a-zA-Z ,']{1,50})）\*\*/) do |zh, en|
          next if %w[自拟题 改编题].include?(zh)

          current["terms"] << [zh, en]
        end
      end
    end
    sections
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  courses = site.pages.select { |p| p.url.match?(%r{\A/(zh/)?(alevel|igcse)/}) && p.data["layout"] == "subjects" }
  courses.group_by { |p| p.data["translation_of"] || p.url }.each_value do |pages|
    sections = pages.to_h { |p| [p, AcademicSearch.sections(p)] }
    sections.each do |page, headings|
      topics = {}
      headings.each do |id, heading|
        terms = sections.values.flat_map { |other| other.dig(id, "terms") || [] }.uniq
        next if terms.empty?

        topics[id] = { "title" => heading["title"], "terms" => terms }
      end
      page.data["search_topics"] = topics unless topics.empty?
      page.data["search_unit"] ||= page.content.lines.first(6).join[/·\s*([A-Z]{2}\d{2})\s*·/, 1]
    end
  end
end
