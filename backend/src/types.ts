export interface Env {
  /** The Cloudflare D1 (SQL) database -- see the [[d1_databases]] binding. */
  DB: D1Database;
  /** Reported by GET /health/db; purely cosmetic. */
  D1_DATABASE_NAME: string;
  CORS_ORIGINS: string;
  FIREBASE_CREDENTIALS_JSON: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
}

/** The decoded Firebase ID token, shaped like firebase_admin's verify_id_token. */
export interface CurrentUser {
  uid: string;
  email?: string;
  phone_number?: string;
}

/** Hono generics: what's in `env` and what middleware puts on the context. */
export interface AppBindings {
  Bindings: Env;
  Variables: {
    db: D1Database;
    user: CurrentUser;
  };
}
