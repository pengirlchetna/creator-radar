import { ORPCError, os } from "@orpc/server";

const base = os.$context<{ headers: Headers }>();

const owners = () =>
  (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Local preview only: lets the dev server's own checks read pages without a Google round trip. */
const devBypass = () =>
  process.env.NODE_ENV !== "production" && process.env.DEV_BYPASS_AUTH === "1";

export const publicProcedure = base.use(async ({ context, next }) => {
  const { auth } = await import("./auth");
  const session = await auth.api.getSession({ headers: context.headers });
  return next({ context: { user: session?.user ?? null } });
});

/** The hub is private: only the owner emails in OWNER_EMAILS get in. */
export const ownerProcedure = publicProcedure.use(({ context, next }) => {
  if (devBypass()) return next({ context: { email: "dev@localhost" } });
  if (!context.user) throw new ORPCError("UNAUTHORIZED");
  if (!owners().includes(context.user.email.toLowerCase()))
    throw new ORPCError("FORBIDDEN", { message: `${context.user.email} is not on this hub's owner list` });
  return next({ context: { email: context.user.email } });
});
