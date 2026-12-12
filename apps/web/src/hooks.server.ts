import type { Handle } from "@sveltejs/kit";
import { building } from "$app/environment";
import { startScheduler } from "$lib/server/scheduler";

if (!building && process.env.NODE_ENV === "production") startScheduler();

const runtimeAuth = () =>
  JSON.stringify({
    issuer: process.env.VITE_RUNABLE_AUTH_ISSUER ?? "",
    applicationId: process.env.APPLICATION_ID ?? "",
  }).replace(/</g, "\\u003c");

export const handle: Handle = async ({ event, resolve }) => {
  if (event.url.pathname.startsWith("/api/auth/")) return (await import("$lib/server/auth")).auth.handler(event.request);
  return resolve(event, { transformPageChunk: ({ html }) => html.replace("%runable.auth%", runtimeAuth()) });
};
