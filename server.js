// Node 18+. Run: GEMINI_API_KEY=your_key node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const KEY = process.env.GEMINI_API_KEY, MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', PORT = +process.env.PORT || 3000;
const FILES = {'/': ['index.html', 'text/html'], '/styles.css': ['styles.css', 'text/css'], '/data.js': ['data.js', 'text/javascript'], '/app.js': ['app.js', 'text/javascript']};

http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => { res.writeHead(code, {'Content-Type': type + '; charset=utf-8'}); res.end(body); };
  const fail = (code, error) => send(code, JSON.stringify({error}));
  // Local use only: rejects other host names, so other websites cannot spend your key.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return fail(403, 'Forbidden');
  if (req.method === 'GET' && FILES[req.url]) return send(200, fs.readFileSync(path.join(__dirname, FILES[req.url][0])), FILES[req.url][1]);
  if (req.method !== 'POST' || req.url !== '/api/ai') return fail(404, 'Not found');
  if (req.headers['content-type'] !== 'application/json') return fail(415, 'JSON only');
  if (!KEY) return fail(500, 'Set GEMINI_API_KEY and restart the server.');
  try {
    const chunks = []; let size = 0;
    for await (const c of req) { if ((size += c.length) > 8e6) return fail(413, 'File is too large.'); chunks.push(c); }
    const {prompt, pdf} = JSON.parse(Buffer.concat(chunks));
    const parts = [{text: String(prompt)}];
    if (pdf) parts.push({inline_data: {mime_type: 'application/pdf', data: pdf}});
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': KEY},
      body: JSON.stringify({contents: [{parts}], generationConfig: {responseMimeType: 'application/json'}})
    });
    const data = await r.json();
    if (!r.ok) return fail(r.status, data.error?.message || 'Gemini request failed.');
    send(200, data.candidates[0].content.parts.map(p => p.text || '').join(''));
  } catch (e) { fail(502, 'The AI request failed. Try again.'); }
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}`));
