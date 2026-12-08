import type { Handle } from "@sveltejs/kit";
import { building } from "$app/environment";
import { auth } from "$lib/server/auth";
import { startScheduler } from "$lib/server/scheduler";

if (!building && process.env.NODE_ENV === "production") startScheduler();

export const handle: Handle = ({ event, resolve }) =>
  event.url.pathname.startsWith("/api/auth/") ? auth.handler(event.request) : resolve(event);
