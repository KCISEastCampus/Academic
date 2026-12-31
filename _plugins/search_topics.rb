# frozen_string_literal: true

require "cgi"
require "digest"
require "json"

# Lessons give matching sections stable IDs and introduce vocabulary as
# **中文（English）**. Keep those definitions ahead of mentions in exercises.
module AcademicSearch
  # Keep the public search vocabulary separate from the full-text corpus.
  # The browser requests this small, versioned index on the first search only.
  def self.practice_index(data, courses)
    titles = courses.to_h { |page| [page.url, page.data["title"]] }
    topics = data.fetch("exam_topics").map do |topic|
      id = topic.fetch("id")
      card = data.fetch("paperpick_practice").fetch(id)
      code = card.fetch("code")
      unit = data.fetch("paperpick_units").fetch(code)
      raise "Wrong PaperPick unit for #{id}" unless unit == topic.values_at("course", "unit")

      names = [topic.fetch("title"), card.fetch("zh")]
      aliases = topic.fetch("lessons").values.map { |url| titles.fetch(url.split("#").first) }
      {
        "id" => id, "code" => code, "chapters" => topic.fetch("chapters", [topic.fetch("chapter")]).join(","),
        "en" => names[0], "zh" => names[1], "aliases" => aliases.uniq - names,
        "lessons" => topic.fetch("lessons")
      }
    end
    { "units" => data.fetch("paperpick_units"), "subjects" => data.fetch("paperpick_subjects"), "topics" => topics }
  end

  # Generate the same introduction for browser previews, Pagefind and the
  # fallback index. Never quote a collapsed hint or answer.
  def self.introduction(page, markdown)
    lead = page.content.split(/<details\b|^###\s|^\x60{3}|^\{%|<div class="(?:worked-example|lesson-check)"/i, 2).first.to_s
    html = markdown.convert(lead)
    plain = ->(text) { CGI.unescapeHTML(text.gsub(/<[^>]+>/, "")).gsub(/\s+/, " ").strip }
    chinese = page.data["lang"] == "zh-CN"
    html.scan(%r{<p>(.*?)</p>}m).flatten.each do |paragraph|
      text = plain.call(paragraph)
      next if text.match?(/[\\$<>|{}]| · |self-written|official marks|自拟题|改编题|印刷页/i)
      next if text.match?(/\A(?:Textbook|Before you start|Prerequisites?|Sources?|For each Quick Check|Attempt each task|开始前|先修|前置|教材|来源|参考书)/i)
      next if chinese && !text.match?(/\p{Han}/)

      # Keep long explanations at a complete sentence boundary.
      text = text[0, 240][/.*(?:[.!?](?=\s)|[。！？])/] || "" if text.length > 240
      return text if (32..240).cover?(text.length)
    end
    # A heading is a better fallback than the first paragraph of a worked
    # solution. Keep the original wording of the lesson and its main sections.
    titles = html.scan(%r{<h2\b[^>]*>(.*?)</h2>}m).flatten.map(&plain).reject do |title|
      title.empty? || title.length > 90 || title.match?(/[\\$<>|{}]|\A(?:introduction|method|practice|before you start|start here|sources|方法|练习|学习目标|开始前)\z/i)
    end
    [page.data["title"], *titles.first(2)].compact.uniq.join(" · ")
  end

  def self.sections(page)
    sections = {}
    current = nil
    page.content.each_line do |line|
      if line.start_with?("## ")
        heading = line.match(/^## (.+?)\s+\{#([\w-]+)\}\s*$/)
        current = nil
        if heading
          title, id = heading.captures
        else
          # Plain English ATX headings often rely on Kramdown GFM's automatic
          # IDs. Match those against explicit translated IDs, but never infer
          # an ID from inline maths, markup or non-ASCII text.
          title = line.delete_prefix("## ").strip
          next unless title.match?(/\A[A-Za-z0-9][A-Za-z0-9 ()'?,.:_&-]*\z/)

          id = title.downcase.gsub(/[^a-z0-9 _-]/, "").tr(" ", "-")
          next if sections.key?(id)
        end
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

# Prefer the verified PaperPick mapping. Other subjects use the site's translation pairs.
Jekyll::Hooks.register :site, :post_read do |site|
  topics = site.data.fetch("exam_topics").to_h { |topic| [topic.fetch("id"), topic] }
  pages = site.pages.to_h { |page| [page.url, page] }
  translations = site.pages.select { |p| p.data["lang"] == "zh-CN" }.to_h { |p| [p.data["translation_of"], p.url] }
  stages = site.data.fetch("subjects").fetch("alevel").flat_map do |subject|
    subject.fetch("units", {}).keys.map { |code| [code, subject.fetch("stage")] }
  end.to_h
  stages["IGCSE"] = "IGCSE"
  ids = {}
  site.data.fetch("study_questions").each do |question|
    question["id"] ||= question.fetch("code")
    question["stage"] = stages.fetch(question.fetch("code"))
    raise "Duplicate question: #{question['id']}" if ids.key?(question["id"])

    ids[question["id"]] = true
    paths = if question["topic"]
              topics.fetch(question["topic"]).fetch("lessons")
            else
              en = question.fetch("lesson")
              { "en" => en, "zh" => translations.fetch(en) }
            end
    question["lessons"] = paths.transform_values { |url| url.split("#").first }
    %w[en zh-CN].each do |lang|
      path = question["lessons"].fetch(lang == "en" ? "en" : "zh")
      lesson = pages.fetch(path)
      raise "Duplicate study route: #{path}" if lesson.data.key?("study_question")

      lesson.data["study_question"] = question
      course = pages.fetch(path.chomp("/").rpartition("/").first + "/")
      (course.data["course_questions"] ||= []) << question
    end
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  # Use the maintained bilingual timetable summary in the shared head and both indexes.
  site.pages.each do |page|
    next unless page.data["layout"] == "timetable"

    page.data["description"] ||= site.data.fetch("timetable_ui").fetch(page.data["lang"] || "en").fetch("description")
  end
  courses = site.pages.select { |p| p.url.match?(%r{\A/(zh/)?(alevel|igcse)/}) && p.data["layout"] == "subjects" }
  markdown = site.find_converter_instance(Jekyll::Converters::Markdown)
  index = AcademicSearch.practice_index(site.data, courses)
  site.data["practice_search"] = index
  site.data["practice_search_version"] = Digest::SHA256.hexdigest(JSON.generate(index))[0, 16]
  courses.group_by { |p| p.data["translation_of"] || p.url }.each_value do |pages|
    sections = pages.to_h { |p| [p, AcademicSearch.sections(p)] }
    sections.each do |page, headings|
      unless page.data["description"] || page.data["search_exclude"]
        intro = AcademicSearch.introduction(page, markdown)
        page.data["description"] = intro if intro
      end
      topics = {}
      headings.each do |id, heading|
        terms = sections.values.flat_map { |other| other.dig(id, "terms") || [] }.uniq
        next if terms.empty?

        topics[id] = { "title" => heading["title"], "terms" => terms }
      end
      # Preserve authored aliases and summaries on pages with inferred terms.
      page.data["search_topics"] = topics.merge(page.data["search_topics"] || {}) unless topics.empty?
      page.data["search_unit"] ||= page.content.lines.first(6).join[/·\s*([A-Z]{2}\d{2})\s*·/, 1]
    end
  end
end
