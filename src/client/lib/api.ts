import { hc, type ClientResponse } from "hono/client";
import type { ApiType } from "../../worker/index";

export const client = hc<ApiType>("/api", { init: { credentials: "same-origin" } });

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

type Success<R> = R extends ClientResponse<infer T, infer S, any> ? (S extends 200 | 201 | 202 ? T : never) : never;

/** Await a typed Hono RPC call; throw ApiError on a non-2xx response. */
export async function call<R extends ClientResponse<any, any, any>>(p: Promise<R>): Promise<Success<R>> {
  let res: R;
  try {
    res = await p;
  } catch {
    throw new ApiError(0, "network", "Can't reach Trackerr. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as any;
  if (!res.ok) {
    throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong.");
  }
  return data as Success<R>;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong.";
}

/**
 * Request bodies and query strings are validated on the server with zod, not
 * Hono validators, so the RPC types don't know about them. This passes them through.
 */
export const rpc = <T,>(args: T) => args as never;
