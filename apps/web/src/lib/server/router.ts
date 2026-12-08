import { ping } from "./procedures/ping";

export const router = { ping };

export type Router = typeof router;
