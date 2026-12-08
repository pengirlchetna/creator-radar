import type { Handle } from "@sveltejs/kit";
import { building } from "$app/environment";
import { startScheduler } from "$lib/server/scheduler";

if (!building && process.env.NODE_ENV === "production") startScheduler();

export const handle: Handle = async ({ event, resolve }) =>
  event.url.pathname.startsWith("/api/auth/") ? (await import("$lib/server/auth")).auth.handler(event.request) : resolve(event);
