// Cloudflare Worker entrypoint for droplet2000.com (Daily Battle API + Shareable Battle Links + Static Assets).

import { purgePlayers } from './players.js';
import { purgeTimeline, timelinePage } from './timeline.js';
import { ENGINE_VER } from './validate.js';
import { handleFeedback } from './feedback.js';
import { handleSiteLikes } from './likes.js';
import {
  jsonResponse,
  handleGetDaily,
  turnstileEnabled,
  handleSubmitDaily,
  handleGetReplay,
  handleInternalPending,
  handleInternalVerifyResults,
} from './daily.js';
import {
  handleShareReplay,
  handleGetSharedReplay,
  handleSharePageRoute,
} from './replays.js';
import {
  getRequestCountry,
  recordErrorEvent,
  handleClientMetrics,
} from './telemetry.js';

export default {
  scheduled(controller, env, ctx) {
    ctx.waitUntil(purgeTimeline(env.DB, controller.scheduledTime));
    ctx.waitUntil(purgePlayers(env.DB, controller.scheduledTime));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === 'www.droplet2000.com') {
      url.protocol = 'https:';
      url.hostname = 'droplet2000.com';
      const status = request.method === 'GET' || request.method === 'HEAD' ? 301 : 308;
      return Response.redirect(url.toString(), status);
    }
    const { pathname } = url;
    const country = getRequestCountry(request);

    // Shareable short battle URL: GET /r/:code -> serves index.html with dynamic OG card + auto-replay bootstrap
    const sharePageMatch = /^\/r\/([A-Za-z0-9_-]{6,32})\/?$/.exec(pathname);
    if (sharePageMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const page = await handleSharePageRoute(request, env, url, sharePageMatch[1], ctx);
        return timelinePage(request, env, page, false);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        recordErrorEvent(env, {
          ctx,
          level: 'error',
          event: 'worker_unhandled_error',
          route: '/r/:code',
          status: 500,
          reason: 'unhandled_error',
          country,
          detail: 'share_page',
          logFields: { method: request.method, path: pathname, error: message },
        });
        if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
          return env.ASSETS.fetch(new Request(new URL('/', url).toString(), { method: 'GET' }));
        }
        return new Response('Internal server error', { status: 500 });
      }
    }

    if (!pathname.startsWith('/api/')) {
      if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        const page = await env.ASSETS.fetch(request);
        return pathname === '/' || pathname === '/index.html' ? timelinePage(request, env, page) : page;
      }
      return new Response('Not Found', { status: 404 });
    }

    try {
      if (pathname === '/api/metrics' && request.method === 'POST') {
        return await handleClientMetrics(request, env, ctx);
      }

      if (!env.DB) {
        recordErrorEvent(env, {
          ctx,
          level: 'error',
          event: 'db_unavailable',
          route: pathname,
          status: 503,
          reason: 'db_unavailable',
          country,
        });
        return jsonResponse({ error: 'Database binding unavailable' }, { status: 503 });
      }

      if (pathname === '/api/feedback' && request.method === 'POST') {
        return await handleFeedback(request, env, ctx);
      }

      if (pathname === '/api/likes' && (request.method === 'GET' || request.method === 'POST')) {
        return await handleSiteLikes(request, env, ctx);
      }

      if (pathname === '/api/daily/config' && request.method === 'GET') {
        return jsonResponse({ turnstileEnabled: await turnstileEnabled(env) });
      }

      if (pathname === '/api/daily' && request.method === 'GET') {
        return await handleGetDaily(request, env, url, Date.now(), ctx);
      }

      if (pathname === '/api/daily/submit' && request.method === 'POST') {
        return await handleSubmitDaily(request, env, ctx);
      }

      if (pathname.startsWith('/api/daily/replay/') && request.method === 'GET') {
        const id = pathname.slice('/api/daily/replay/'.length);
        return await handleGetReplay(request, env, id);
      }

      if (pathname === '/api/replays/share' && request.method === 'POST') {
        return await handleShareReplay(request, env, ctx, url);
      }

      if (pathname.startsWith('/api/replays/') && request.method === 'GET') {
        const code = pathname.slice('/api/replays/'.length);
        return await handleGetSharedReplay(request, env, ctx, code);
      }

      if (pathname === '/api/internal/pending' && request.method === 'GET') {
        return await handleInternalPending(request, env, url);
      }

      if (pathname === '/api/internal/verify-results' && request.method === 'POST') {
        return await handleInternalVerifyResults(request, env, Date.now(), ctx);
      }

      if (pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, service: 'droplet2000-daily', engineVer: ENGINE_VER });
      }

      return jsonResponse({ error: 'Not Found' }, { status: 404 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      recordErrorEvent(env, {
        ctx,
        level: 'error',
        event: 'worker_unhandled_error',
        route: pathname,
        status: 500,
        reason: 'unhandled_error',
        country,
        detail: request.method,
        logFields: { method: request.method, path: pathname, error: message },
      });
      return jsonResponse({ error: 'Internal server error' }, { status: 500 });
    }
  },
};
