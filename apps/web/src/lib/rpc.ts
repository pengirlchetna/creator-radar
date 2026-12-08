import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { Router } from "$lib/server/router";

const link = new RPCLink({
  url: () => `${window.location.origin}/api/rpc`,
  fetch: (request, init) => globalThis.fetch(request, init),
});

export const client: RouterClient<Router> = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
