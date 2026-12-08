import type { Handle } from "@sveltejs/kit";
import { building } from "$app/environment";
import { startScheduler } from "$lib/server/scheduler";

if (!building && process.env.NODE_ENV === "production") startScheduler();

export const handle: Handle = ({ event, resolve }) => resolve(event);
