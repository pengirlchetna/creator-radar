import { createAuthClient } from "better-auth/svelte";
import { managedAuthClient } from "@runablehq/managed-auth/client";

// The Docker build has no env, so the browser reads the issuer and app id the server
// writes into the page at request time (hooks.server.ts), falling back to Vite's build env in dev.
type RuntimeAuth = { issuer?: string; applicationId?: string };
const runtime: RuntimeAuth =
  typeof window === "undefined"
    ? { issuer: globalThis.process?.env?.VITE_RUNABLE_AUTH_ISSUER, applicationId: globalThis.process?.env?.APPLICATION_ID }
    : ((window as unknown as { __RUNABLE_AUTH__?: RuntimeAuth }).__RUNABLE_AUTH__ ?? {});

const issuer = runtime.issuer || import.meta.env.VITE_RUNABLE_AUTH_ISSUER;
const applicationId = runtime.applicationId || import.meta.env.VITE_APPLICATION_ID;

export const authClient = createAuthClient({
  baseURL:
    typeof window === "undefined"
      ? globalThis.process?.env?.WEBSITE_URL || import.meta.env.VITE_WEBSITE_URL
      : window.location.origin,
  basePath: "/api/auth",
  plugins: issuer && applicationId ? [managedAuthClient({ applicationId, issuer })] : [],
});
