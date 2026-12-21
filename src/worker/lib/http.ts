import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";

export class ApiError extends HTTPException {
  constructor(status: ContentfulStatusCode, public code: string, message: string) {
    super(status, { message });
  }
}

export const badRequest = (msg: string, code = "bad_request") => new ApiError(400, code, msg);
export const unauthorized = (msg = "Please log in.") => new ApiError(401, "unauthorized", msg);
export const forbidden = (msg = "You don't have access to this.", code = "forbidden") => new ApiError(403, code, msg);
export const notFound = (msg = "Not found.") => new ApiError(404, "not_found", msg);
export const conflict = (msg: string, code = "conflict") => new ApiError(409, code, msg);

export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw badRequest("Request body must be JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join(".");
    throw new ApiError(422, "validation", field ? `${field}: ${issue.message}` : issue.message);
  }
  return parsed.data;
}

/** Public base URL for links we hand out. Falls back to the request's origin. */
export function appUrl(c: Context): string {
  const configured = (c.env as { APP_URL?: string }).APP_URL;
  if (configured && !configured.includes("example")) return configured.replace(/\/$/, "");
  return new URL(c.req.url).origin;
}

/** True for a unique-constraint failure, however the driver wraps it. */
export function isUniqueViolation(e: unknown): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur; i++) {
    if (String(cur).includes("UNIQUE")) return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}
