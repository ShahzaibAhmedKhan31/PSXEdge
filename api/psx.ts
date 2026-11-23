/**
 * Vercel Function that forwards /psx/* to the PSX Data Portal.
 *
 * Why a function instead of a plain `vercel.json` rewrite: an external rewrite
 * is executed at the edge closest to the visitor. For visitors in Pakistan that
 * is Vercel's Mumbai edge (bom1), whose egress IPs are in India, and PSX's
 * DDoS provider (DOSarrest) answers those with "462 Forbidden Region". A
 * function runs in the region pinned in `vercel.json` (`regions`), so the
 * request to PSX comes from a region PSX accepts.
 *
 * Deliberately narrow: fixed upstream host, GET only, path restricted to the
 * portal's simple URL shape, no cookies or client headers forwarded.
 */

const UPSTREAM = 'https://dps.psx.com.pk';
const SAFE_PATH = /^[A-Za-z0-9_\-./]{1,200}$/;
const TIMEOUT_MS = 8000;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = (url.searchParams.get('path') ?? '').replace(/^\/+/, '');

  if (!path || !SAFE_PATH.test(path) || path.includes('..')) {
    return new Response('Invalid PSX path.', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(`${UPSTREAM}/${path}`, {
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: `${UPSTREAM}/`,
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
      },
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-PSX-Upstream-Status': String(upstream.status),
      },
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return new Response(aborted ? 'PSX did not respond in time.' : 'Could not reach PSX.', {
      status: aborted ? 504 : 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  } finally {
    clearTimeout(timer);
  }
}
