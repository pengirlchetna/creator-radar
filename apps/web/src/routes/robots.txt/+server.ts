import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ url }) =>
  new Response(`User-agent: *
Allow: /
Sitemap: ${url.origin}/sitemap.xml
`);
