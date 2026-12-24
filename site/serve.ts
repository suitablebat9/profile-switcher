import * as fs from 'node:fs/promises';
import path from 'node:path';
const directory = path.join(path.dirname(import.meta.path), 'dist');
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
export async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/profile-switcher') return Response.redirect(new URL('/profile-switcher/', url), 308);
  let relative: string;
  try { relative = decodeURIComponent(url.pathname).replace(/^\/profile-switcher\//, '/').replace(/^\/+/, '') || 'index.html'; } catch { return new Response('Bad path', { status: 400 }); }
  const location = path.resolve(directory, relative);
  if (!location.startsWith(directory + '/')) return new Response('Not found', { status: 404 });
  const stat = await fs.stat(location).catch(() => null);
  const found = stat?.isFile(); const file = Bun.file(found ? location : path.join(directory, '404.html'));
  const headers = new Headers({ 'Content-Type': found ? types[path.extname(location)] || 'application/octet-stream' : types['.html'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" });
  return new Response(request.method === 'HEAD' ? null : file, { status: found ? 200 : 404, headers });
}
if (import.meta.main) {
  const server = Bun.serve({ hostname: '127.0.0.1', port: Number(process.env.PORT || 4320), fetch: handle });
  console.log(`Preview: ${server.url}profile-switcher/`);
}
