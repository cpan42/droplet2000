import { jsonResponse } from './daily.js';
import { checkRateLimit } from './rateLimit.js';
import { readBoundedJson } from './validate.js';

export async function handleFeedback(request, env, ctx) {
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return jsonResponse({ error: 'Invalid origin' }, { status: 403 });
  }
  const body = await readBoundedJson(request, 4096);
  if (!body.ok) return jsonResponse({ error: body.error }, { status: body.status });
  const { submissionId, message } = body.data || {};
  if (typeof submissionId !== 'string' || !/^[a-f0-9]{32}$/.test(submissionId) ||
      typeof message !== 'string' || !message.trim() || Array.from(message).length > 300 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff]/u.test(message)) {
    return jsonResponse({ error: 'Invalid feedback' }, { status: 400 });
  }
  const rawEmail = body.data.email ?? '';
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : null;
  // Accept a single mailbox, never a display name or a list of recipients.
  if (email === null || email.length > 254 || (email && !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(email))) {
    return jsonResponse({ error: 'Invalid email' }, { status: 400 });
  }
  const limit = await checkRateLimit(env.DB, ctx, request, env, { scope: 'feedback', limitPerMin: 5 });
  if (!limit.allowed) {
    return jsonResponse({ error: 'Try again later' }, {
      status: 429, extraHeaders: { 'Retry-After': String(limit.retryAfterSec) },
    });
  }
  // Never echo the message in telemetry or error responses. Retried submissions are idempotent.
  try {
    await env.DB.prepare(
      'INSERT INTO site_feedback (submission_id, message, email, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(submission_id) DO NOTHING'
    ).bind(submissionId, message.trim(), email || null, Date.now()).run();
    return jsonResponse({ ok: true });
  } catch {
    return jsonResponse({ error: 'Feedback unavailable' }, { status: 503 });
  }
}
