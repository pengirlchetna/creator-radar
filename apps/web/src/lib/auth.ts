import { createAuthClient } from "better-auth/svelte";
import { managedAuthClient } from "@runablehq/managed-auth/client";

const issuer = import.meta.env.VITE_RUNABLE_AUTH_ISSUER;

export const authClient = createAuthClient({
  baseURL: typeof window === "undefined" ? import.meta.env.VITE_WEBSITE_URL : window.location.origin,
  basePath: "/api/auth",
  plugins: issuer
    ? [managedAuthClient({ applicationId: import.meta.env.VITE_APPLICATION_ID, issuer })]
    : [],
});
