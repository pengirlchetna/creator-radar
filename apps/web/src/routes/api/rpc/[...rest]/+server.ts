import { RPCHandler } from "@orpc/server/fetch";
import { CORSPlugin } from "@orpc/server/plugins";
import { error } from "@sveltejs/kit";
import { router } from "$lib/server/router";
import type { RequestHandler } from "./$types";

const handler = new RPCHandler(router, { plugins: [new CORSPlugin()] });

export const fallback: RequestHandler = async ({ request }) => {
  const { matched, response } = await handler.handle(request, {
    prefix: "/api/rpc",
    context: { headers: request.headers },
  });

  if (!matched) error(404, "No such procedure");

  return response;
};
