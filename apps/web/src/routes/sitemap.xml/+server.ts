import type { RequestHandler } from "./$types";

const paths = Object.keys(import.meta.glob("/src/routes/**/+page.svelte"))
  .filter((file) => !file.includes("[") && !file.includes("/(app)/"))
  .map(
    (file) =>
      file.replace(/^\/src\/routes|\/\([^)]+\)|\/?\+page\.svelte$/g, "") || "/",
  );

export const GET: RequestHandler = ({ url }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${new URL(path, url.origin).href}</loc></url>`).join("\n")}
</urlset>
`,
    { headers: { "content-type": "application/xml" } },
  );
