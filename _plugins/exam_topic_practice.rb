# frozen_string_literal: true

# The Markdown fallback stays at the end, after every attempt. Move the rendered
# card ahead of end matter only when every later disclosure is about sources.
# Use the shared bilingual heading IDs, without changing the lessons or their TOCs.
Jekyll::Hooks.register :pages, :post_convert do |page|
  next unless page.data["layout"] == "subjects" && !page.data["course_index"]

  html = page.content
  card = html[/^<aside class="exam-topic-practice" .*?<\/aside>/m]
  next unless card

  boundary = html.index(/^<h2 id="(?:next-step|quick-reference|sources|sources-and-scope|sources-and-next|next-study-session|examination-connection-and-next-step)"/)
  next unless boundary && boundary < html.index(card)

  tail = html[boundary..]
  disclosures = tail.scan(/<details\b/).length
  references = tail.scan(/<details\b[^>]*>\s*<summary>[^<]*(?:sources|scope|references|来源|范围|官方依据)[^<]*<\/summary>/i).length
  next unless disclosures == references && disclosures == tail.scan(%r{</details>}).length

  page.content = html.sub(card, "").insert(boundary, card + "\n\n")
end
