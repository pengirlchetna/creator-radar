import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { Router } from "$lib/server/router";
import { authClient } from "$lib/auth";

const link = new RPCLink({
  url: () => `${window.location.origin}/api/rpc`,
  headers: async () => {
    const managed = (authClient as unknown as { managedAuth?: { getToken: () => Promise<string | null> | string | null } }).managedAuth;
    const token = managed ? await managed.getToken() : null;
    return token ? { authorization: `Bearer ${token}` } : {};
  },
  fetch: (request, init) => globalThis.fetch(request, init),
});

export const client: RouterClient<Router> = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
