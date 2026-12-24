
// PortfolioForge backend
// Requires Node.js 18+
// Run: node --env-file=.env server.js

const http = require('http');
const fs = require('fs');
const path = require('path');

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const PORT = Number(process.env.PORT) || 3000;

const FILES = {
  '/': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'],
  '/data.js': ['data.js', 'text/javascript'],
  '/app.js': ['app.js', 'text/javascript']
};

const MAX_REQUEST_SIZE = 8e6;
const MAX_PDF_SIZE = 4e6;
const MAX_PROMPT_LENGTH = 20000;
const AI_TIMEOUT = 60000;

// Basic in-memory rate limiting for the AI endpoint.
const RATE_LIMIT = 20;
const RATE_WINDOW = 60 * 1000;
const rateLimits = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const record = rateLimits.get(ip);

  if (!record || now - record.start >= RATE_WINDOW) {
    rateLimits.set(ip, { start: now, count: 1 });
    return true;
  }

  if (record.count >= RATE_LIMIT) {
    return false;
  }

  record.count++;
  return true;
}

http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, {
      'Content-Type': type + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    });

    res.end(body);
  };

  const fail = (code, error) => {
    return send(code, JSON.stringify({ error }));
  };

  // Local use only.
  if (
    ![`localhost:${PORT}`, `127.0.0.1:${PORT}`]
      .includes(req.headers.host)
  ) {
    return fail(403, 'Forbidden');
  }

  // Serve frontend files.
  if (req.method === 'GET' && FILES[req.url]) {
    try {
      const [file, type] = FILES[req.url];
      const filePath = path.join(__dirname, file);

      if (!fs.existsSync(filePath)) {
        return fail(404, 'File not found.');
      }

      return send(200, fs.readFileSync(filePath), type);
    } catch {
      return fail(500, 'Unable to load file.');
    }
  }

  // Only accept POST requests to the AI endpoint.
  if (req.method !== 'POST' || req.url !== '/api/ai') {
    return fail(404, 'Not found');
  }

  // Apply rate limiting to AI requests.
  const clientIP = req.socket.remoteAddress || 'unknown';

  if (!checkRateLimit(clientIP)) {
    return fail(429, 'Too many AI requests. Please wait a minute.');
  }

  // Validate content type.
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i
      .test(req.headers['content-type'] || '')
  ) {
    return fail(415, 'JSON only');
  }

  if (!KEY) {
    return fail(500, 'Set GEMINI_API_KEY and restart the server.');
  }

  try {
    // Read request with a size limit.
    const chunks = [];
    let size = 0;

    for await (const chunk of req) {
      size += chunk.length;

      if (size > MAX_REQUEST_SIZE) {
        return fail(413, 'Request is too large.');
      }

      chunks.push(chunk);
    }

    // Parse JSON safely.
    let body;

    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return fail(400, 'Invalid JSON request.');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail(400, 'Request must be a JSON object.');
    }

    const { prompt, pdf } = body;

    // Validate prompt.
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return fail(400, 'A valid prompt is required.');
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return fail(413, 'Prompt is too long.');
    }

    // Validate optional PDF Base64 data.
    if (pdf !== undefined && pdf !== null) {
      if (
        typeof pdf !== 'string' ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/
          .test(pdf)
      ) {
        return fail(400, 'Invalid PDF data.');
      }

      const pdfBuffer = Buffer.from(pdf, 'base64');

      if (pdfBuffer.length > MAX_PDF_SIZE) {
        return fail(413, 'PDF must be under 4 MB.');
      }

      // Basic PDF signature check.
      if (
        pdfBuffer.length < 5 ||
        pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-'
      ) {
        return fail(400, 'Uploaded file is not a valid PDF.');
      }
    }

    // Prepare Gemini request.
    const parts = [{ text: prompt.trim() }];

    if (pdf) {
      parts.push({
        inline_data: {
          mime_type: 'application/pdf',
          data: pdf
        }
      });
    }

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': KEY
      },
      body: JSON.stringify({
        contents: [{ parts }]
      })
    };

    // Request timeout, including response body reading.
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      AI_TIMEOUT
    );

    let response;
    let aiData;

    try {
      response = await fetch(url, {
        ...options,
        signal: controller.signal
      });

      try {
        aiData = await response.json();
      } catch (error) {
        if (error.name === 'AbortError') {
          throw error;
        }

        return fail(502, 'Invalid response from AI provider.');
      }
    } finally {
      clearTimeout(timeout);
    }

    // Handle Gemini errors.
    if (!response.ok) {
      const message = aiData?.error?.message;

      return fail(
        response.status >= 400 && response.status < 500
          ? response.status
          : 502,
        typeof message === 'string'
          ? message
          : 'Gemini request failed.'
      );
    }

    // Validate Gemini response structure.
    const candidates = aiData?.candidates;

    if (
      !Array.isArray(candidates) ||
      !candidates[0]?.content?.parts ||
      !Array.isArray(candidates[0].content.parts)
    ) {
      return fail(502, 'AI returned an unexpected response.');
    }

    const result = candidates[0].content.parts
      .map(part => typeof part.text === 'string' ? part.text : '')
      .join('');

    if (!result.trim()) {
      return fail(502, 'AI returned an empty response.');
    }

    // Preserve the frontend's existing response contract.
    send(200, result);

  } catch (error) {
    if (error.name === 'AbortError') {
      return fail(504, 'AI request timed out. Please try again.');
    }

    console.error('AI request error:', error.message);

    return fail(502, 'The AI request failed. Try again.');
  }

}).listen(PORT, '127.0.0.1', () => {
  console.log(`PortfolioForge running at http://localhost:${PORT}`);
});
