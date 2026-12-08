import type { Router } from "@app/web/router";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { z } from "zod";

const apiUrl = z
  .url()
  .default("http://localhost:5173")
  .parse(process.env.EXPO_PUBLIC_API_URL);

const link = new RPCLink({ url: `${apiUrl}/api/rpc` });

const client: RouterClient<Router> = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
