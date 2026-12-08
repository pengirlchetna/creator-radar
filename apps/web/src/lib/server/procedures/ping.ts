import { os } from "@orpc/server";
import { z } from "zod";

export const ping = os
  .input(z.object({ name: z.string().trim().min(1).max(100) }))
  .output(z.object({ message: z.string(), at: z.iso.datetime() }))
  .handler(({ input }) => ({
    message: `Hello, ${input.name}.`,
    at: new Date().toISOString(),
  }));
