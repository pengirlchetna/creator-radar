import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { runableManagedAuth } from "@runablehq/managed-auth/server";
import { db } from "./db";

const applicationId = process.env.APPLICATION_ID ?? "";
const issuer = process.env.VITE_RUNABLE_AUTH_ISSUER ?? "";

export const auth = betterAuth({
  basePath: "/api/auth",
  baseURL: process.env.WEBSITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "sqlite" }),
  emailAndPassword: { enabled: !issuer },
  trustedOrigins: [
    process.env.WEBSITE_URL ?? "",
    "http://localhost:5173",
    "http://localhost:5174",
    `runable-${applicationId}://`,
  ].filter(Boolean),
  plugins: issuer ? [...runableManagedAuth({ applicationId, issuer })] : [bearer()],
});
