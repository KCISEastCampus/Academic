# Academic response headers

Review `academic-response-headers.json` as a single rule in the zone’s `http_response_headers_transform` phase. The proposed rule is disabled. Inspect existing header transforms and application policies before adding it, since `set` replaces a header with the same name. The hostname expression limits the rule to Academic.

For staging, replace the hostname in the expression and the `.invalid` placeholder in `reporting-endpoints` with an approved HTTPS reporting endpoint. Confirm its access and retention settings, since violation reports can contain page addresses. Load an ordinary chapter, a PDF, site search, a MathJax answer and an embedded course. Review the report-only CSP observations, and include confirmed school embedder origins in `frame-ancestors` before considering enforcement. Verify any lessons that embed camera, microphone or location tools before applying the proposed Permissions Policy.

After applying an approved rule, check the HTML response headers on both a course and an actual missing page. Check the HTTPS robots response for both Cloudflare’s managed directives and the origin’s sitemap address.

[Cloudflare response header rules](https://developers.cloudflare.com/rules/transform/response-header-modification/create-api/) · [Managed robots.txt](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)
