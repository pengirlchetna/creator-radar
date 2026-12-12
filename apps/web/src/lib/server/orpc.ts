import { ORPCError, os } from "@orpc/server";

const base = os.$context<{ headers: Headers }>();

const owners = () =>
  (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Local preview only: lets the dev server's own checks use the owner buttons without a Google round trip. */
const devBypass = () => process.env.NODE_ENV !== "production" && process.env.DEV_BYPASS_AUTH === "1";

const isOwner = (email: string | null | undefined) => !!email && owners().includes(email.toLowerCase());

/** Anyone can read the hub: no sign-in. The session, when there is one, decides canEdit. */
export const publicProcedure = base.use(async ({ context, next }) => {
  if (devBypass()) return next({ context: { email: "dev@localhost" as string | null, canEdit: true } });
  let email: string | null = null;
  if (context.headers.get("authorization") || context.headers.get("cookie")) {
    const { auth } = await import("./auth");
    const session = await auth.api.getSession({ headers: context.headers }).catch(() => null);
    email = session?.user?.email ?? null;
  }
  return next({ context: { email, canEdit: isOwner(email) } });
});

/** Anything that changes the hub or spends data credits: only the owner emails in OWNER_EMAILS. */
export const ownerProcedure = publicProcedure.use(({ context, next }) => {
  if (context.canEdit) return next({ context });
  if (!context.email) throw new ORPCError("UNAUTHORIZED", { message: "This hub is read-only. Only its owner can change it." });
  throw new ORPCError("FORBIDDEN", { message: `${context.email} can view this hub but not change it` });
});
