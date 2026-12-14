// This API has no public list, detail or administration endpoints.
const reply = (status, body) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});
const error = (status, code) => reply(status, { error: code });
const topics = new Set(['events', 'academic', 'correction', 'other']);
const contact = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:^|\D)1[3-9]\d{9}(?:\D|$)|(?:学号|电话|微信号|身份证号|student\s*id)\s*[:：]?\s*\w{5,}/i;
async function smallJSON(request) {
  if (!request.body || Number(request.headers.get('content-length')) > 4096) return null;
  const bytes = new Uint8Array(4096);
  const reader = request.body.getReader();
  let used = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      if (used + value.length > bytes.length) { await reader.cancel(); return null; }
      bytes.set(value, used);
      used += value.length;
    }
    return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, used)));
  } catch { return null; }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const local = env.LOCAL === 'yes' && url.hostname === '127.0.0.1';
    if (url.pathname !== '/student-council/api/feedback' || (!local && url.origin !== 'https://academic.kcisec.site')) return error(404, 'missing');
    if (!env.DB || (!local && !env.GUARD)) return error(503, 'unavailable');
    if (request.method === 'GET') return reply(200, {open:true, preview:local});
    if (request.method !== 'POST') return error(405, 'method');
    if (request.headers.get('origin') !== url.origin ||
        !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return error(403, 'origin');
    try {
      if (env.GUARD) {
        const limited = await env.GUARD.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'});
        if (!limited.success) return error(429, 'rate');
      }
      const {topic, message, receipt} = await smallJSON(request) || {};
      if (typeof receipt !== 'string' || !/^[a-f0-9]{64}$/.test(receipt) || !topics.has(topic) ||
          typeof message !== 'string' || !message.trim() || message.length > 800 ||
          /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)) return error(400, 'invalid');
      if (contact.test(message)) return error(400, 'contact');
      // A network retry must not generate a second suggestion or edit an accepted one.
      await env.DB.prepare('INSERT INTO suggestions(receipt,topic,message) VALUES(?,?,?) ON CONFLICT(receipt) DO NOTHING')
        .bind(receipt, topic, message.trim()).run();
      return reply(200, {ok:true});
    } catch { return error(503, 'unavailable'); }
  }
};
