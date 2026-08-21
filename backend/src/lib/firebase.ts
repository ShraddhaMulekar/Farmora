import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'jose';

import { httpError } from './http';
import type { CurrentUser, Env } from '../types';

/**
 * Replaces firebase-admin, which cannot run on Workers at all: it reaches
 * Firestore/Auth over gRPC, and the runtime has no HTTP/2 bidirectional
 * streaming (see firebase-admin-node#2377, workerd#6455).
 *
 * Two capabilities are needed, and neither requires the SDK:
 *   - verifying ID tokens, which is plain RS256 JWT verification against
 *     Google's published keys;
 *   - two admin calls (lookup by email, delete user), which are REST endpoints
 *     authorised by a service-account-signed JWT.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

// Firebase signs ID tokens with these rotating public keys. Must be the
// robot/v1/metadata/jwk endpoint -- the similarly-named
// service_accounts/v1/jwks path does not serve a JWKS and returns a non-200.
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const IDENTITY_TOOLKIT = 'https://identitytoolkit.googleapis.com/v1';

// Matches TOKEN_CLOCK_SKEW_SECONDS in the Python app/core/security.py.
const CLOCK_TOLERANCE_SECONDS = 60;

// Module scope survives between requests inside a Durable Object, so the JWKS
// and the OAuth2 token are fetched once and reused rather than per request.
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let cachedToken: { value: string; expiresAt: number } | null = null;

function getJwks() {
  if (!jwks) jwks = createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  return jwks;
}

export function serviceAccount(env: Env): ServiceAccount {
  if (!env.FIREBASE_CREDENTIALS_JSON) {
    throw httpError(
      503,
      'Firebase is not configured - set the FIREBASE_CREDENTIALS_JSON secret to a ' +
        'service account key JSON.',
    );
  }
  let parsed: ServiceAccount;
  try {
    parsed = JSON.parse(env.FIREBASE_CREDENTIALS_JSON) as ServiceAccount;
  } catch (err) {
    throw httpError(503, `FIREBASE_CREDENTIALS_JSON is not valid JSON: ${String(err)}`);
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw httpError(
      503,
      'FIREBASE_CREDENTIALS_JSON is missing project_id, client_email, or private_key.',
    );
  }
  return parsed;
}

/**
 * Verifies a Firebase ID token and returns the decoded claims. Mirrors
 * firebase_admin.auth.verify_id_token, including its 60s clock skew. Revocation
 * is not checked because the Python call left check_revoked at its default of
 * False, so a revoked-but-unexpired token was accepted there too.
 */
export async function verifyIdToken(env: Env, idToken: string): Promise<CurrentUser> {
  const { project_id: projectId } = serviceAccount(env);

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(idToken, getJwks(), {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'ERR_JWT_EXPIRED') {
      throw httpError(401, 'Token has expired. Sign in again to get a new one.', {
        'WWW-Authenticate': 'Bearer',
      });
    }
    // Couldn't retrieve Google's signing keys -- the token may well be fine, so
    // report a transient failure instead of blaming the caller. Reporting this
    // as a 401 would tell users to sign in again over and over while the real
    // fault sat on the key-fetch path.
    const message = err instanceof Error ? err.message : String(err);
    if (
      code === 'ERR_JWKS_TIMEOUT' ||
      err instanceof TypeError ||
      message.includes('JSON Web Key Set')
    ) {
      throw httpError(503, `Could not verify token right now: ${message}`);
    }
    throw httpError(401, 'Invalid authentication token.', { 'WWW-Authenticate': 'Bearer' });
  }

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid) {
    throw httpError(401, 'Invalid authentication token.', { 'WWW-Authenticate': 'Bearer' });
  }

  return {
    uid,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    phone_number: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
  };
}

/** Exchanges the service account key for an OAuth2 access token (JWT bearer flow). */
async function accessToken(env: Env): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt > now + 60) return cachedToken.value;

  const account = serviceAccount(env);
  const key = await importPKCS8(account.private_key.replace(/\\n/g, '\n'), 'RS256');
  const assertion = await new SignJWT({
    scope: [
      'https://www.googleapis.com/auth/identitytoolkit',
      'https://www.googleapis.com/auth/firebase',
    ].join(' '),
  })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!response.ok) {
    throw new Error(`Google token exchange failed (${response.status}): ${await response.text()}`);
  }
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: now + body.expires_in };
  return body.access_token;
}

async function identityToolkit(env: Env, method: string, payload: unknown): Promise<unknown> {
  const { project_id: projectId } = serviceAccount(env);
  const token = await accessToken(env);
  const response = await fetch(`${IDENTITY_TOOLKIT}/projects/${projectId}/accounts:${method}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Identity Toolkit ${method} failed (${response.status}): ${await response.text()}`);
  }
  return response.json();
}

/** Replaces firebase_auth.get_user_by_email + UserNotFoundError handling. */
export async function emailExists(env: Env, email: string): Promise<boolean> {
  const result = (await identityToolkit(env, 'lookup', { email: [email] })) as {
    users?: unknown[];
  };
  return Array.isArray(result.users) && result.users.length > 0;
}

/** Replaces firebase_auth.delete_user; a missing user is not an error. */
export async function deleteAuthUser(env: Env, uid: string): Promise<void> {
  try {
    await identityToolkit(env, 'delete', { localId: uid });
  } catch (err) {
    // firebase_admin swallowed UserNotFoundError here; the REST API reports the
    // same condition as USER_NOT_FOUND, so treat it as already-deleted.
    if (String(err).includes('USER_NOT_FOUND')) return;
    throw err;
  }
}

export function firebaseProjectId(env: Env): string {
  return serviceAccount(env).project_id;
}

/**
 * Proves the service account key actually works by minting an access token
 * (cached afterwards, so this is only expensive once). The Python health check
 * merely asked whether the SDK had been initialised, which stayed green even
 * with an unusable key.
 */
export async function ensureAdminAccess(env: Env): Promise<void> {
  await accessToken(env);
}
