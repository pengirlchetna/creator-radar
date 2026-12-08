import { os } from "@orpc/server";

const base = os.$context<{ headers: Headers }>();

/** The hub is open: anyone with the link can read it and use its buttons, no sign-in. */
export const publicProcedure = base;
export const ownerProcedure = base;
