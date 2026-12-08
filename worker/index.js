// Cloudflare Worker entrypoint for droplet2000.com (Daily Battle API + Shareable Battle Links + Static Assets).

import {
  jsonResponse,
  handleGetDaily,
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Shareable short battle URL: GET /r/:code -> serves index.html with dynamic OG card + auto-replay bootstrap
    const sharePageMatch = /^\/r\/([A-Za-z0-9_-]{6,32})\/?$/.exec(pathname);
    if (sharePageMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        return await handleSharePageRoute(request, env, url, sharePageMatch[1]);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(JSON.stringify({ message: 'Share page route error', error: message, path: pathname }));
        if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
          return env.ASSETS.fetch(new Request(new URL('/', url).toString(), { method: 'GET' }));
        }
        return new Response('Internal server error', { status: 500 });
      }
    }

    if (!pathname.startsWith('/api/')) {
      if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not Found', { status: 404 });
    }

    try {
      if (!env.DB) {
        return jsonResponse({ error: 'Database binding unavailable' }, { status: 503 });
      }

      if (pathname === '/api/daily' && request.method === 'GET') {
        return await handleGetDaily(request, env, url);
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
        return await handleInternalVerifyResults(request, env);
      }

      if (pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, service: 'droplet2000-daily' });
      }

      return jsonResponse({ error: 'Not Found' }, { status: 404 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ message: 'Unhandled Worker API error', error: message, path: pathname }));
      return jsonResponse({ error: 'Internal server error' }, { status: 500 });
    }
  },
};
