import { createApp } from './app';

/**
 * The Worker entrypoint, and nothing more.
 *
 * Earlier revisions ran the whole API inside a Durable Object. That was not a
 * tuning choice: MongoDB Atlas needs a TCP+TLS+SCRAM handshake per connection
 * (~300ms from a Worker), so the API had to live somewhere stateful enough to
 * hold a connection pool between requests.
 *
 * D1 is Cloudflare's own SQL database and is reached over a binding rather than
 * a socket -- there is no connection to pool, no handshake to amortise and
 * nothing to keep warm. So the API runs directly in the (stateless, globally
 * distributed) Worker isolate again, and the Durable Object is retired by the
 * `v3` migration in wrangler.toml.
 */
export default createApp();
