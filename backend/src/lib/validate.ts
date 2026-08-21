import type { Context } from 'hono';
import type { z } from 'zod';

import { httpError } from './http';

/**
 * Parses and validates a JSON body, rejecting with 422 like FastAPI/Pydantic
 * does. FastAPI's 422 `detail` is an array of error objects, but the mobile app
 * only ever reads `detail` as a string, so we flatten to a readable sentence --
 * strictly easier for the client to surface than the array was.
 */
export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw httpError(422, 'Request body must be valid JSON.');
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => {
        const path = issue.path.join('.');
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join('; ');
    throw httpError(422, detail);
  }
  return result.data;
}

/**
 * Pydantic treats an explicit JSON `null` and an omitted key identically -- both
 * arrive as None, and the services check `is not None`. Zod keeps them distinct,
 * so collapse null into undefined to preserve that behaviour.
 */
export function nullToUndefined<T extends Record<string, unknown>>(
  obj: T,
): { [K in keyof T]: Exclude<T[K], null> } {
  const out = {} as Record<string, unknown>;
  for (const [key, value] of Object.entries(obj)) {
    out[key] = value === null ? undefined : value;
  }
  return out as { [K in keyof T]: Exclude<T[K], null> };
}
