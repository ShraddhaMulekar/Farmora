import { HTTPException } from 'hono/http-exception';

/**
 * Raises the same wire format FastAPI's HTTPException produces -- a JSON body
 * of `{"detail": "..."}`. The mobile app reads `data?.detail` directly
 * (see mobile-app/src/services/orderService.ts), so this shape is load-bearing.
 */
export function httpError(
  status: number,
  detail: string,
  headers?: Record<string, string>,
): HTTPException {
  return new HTTPException(status as never, {
    res: new Response(JSON.stringify({ detail }), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    }),
  });
}

/**
 * Every FastAPI route wrapped its service call in `except Exception` and
 * re-raised as a 503 with the exception text. This mirrors that: known
 * HTTPExceptions pass through untouched, anything unexpected becomes a 503
 * carrying the message.
 */
export async function as503<T>(prefix: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof HTTPException) throw err;
    throw httpError(503, `${prefix}: ${errorMessage(err)}`);
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
