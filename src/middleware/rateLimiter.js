const { tokenBucket } = require("../algorithms/tokenBucket");
const { slidingWindow } = require("../algorithms/slidingWindow");
const { db } = require("../config/db");

/**
 * Rate limiter middleware factory.
 *
 * Usage:
 *   app.use('/api', rateLimiter())              // uses API key from header
 *   app.use('/api', rateLimiter({ log: false })) // skip DB logging
 *
 * Clients are identified by the X-API-Key header.
 * Config (algorithm, limits) is fetched from PostgreSQL and
 * cached in-process for 30 seconds to avoid DB hits on every request.
 */

const clientCache = new Map(); // simple in-memory cache
const CACHE_TTL_MS = 30_000;

async function getClient(apiKey) {
  const cached = clientCache.get(apiKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  const result = await db.query("SELECT * FROM clients WHERE id = $1", [
    apiKey,
  ]);
  if (result.rows.length === 0) return null;

  const data = result.rows[0];
  clientCache.set(apiKey, { data, ts: Date.now() });
  return data;
}

function rateLimiter({ log = true } = {}) {
  return async (req, res, next) => {
    const apiKey = req.headers["x-api-key"];

    if (!apiKey) {
      return res.status(401).json({
        error: "Missing X-API-Key header",
        hint: "Register a client at POST /clients to get an API key",
      });
    }

    let client;
    try {
      client = await getClient(apiKey);
    } catch (err) {
      console.error("[RateLimiter] DB error:", err.message);
      // Fail open: allow request if DB is down (availability > strict limiting)
      return next();
    }

    if (!client) {
      return res.status(401).json({ error: "Invalid API key" });
    }

    let result;
    try {
      if (client.algorithm === "sliding_window") {
        result = await slidingWindow(
          apiKey,
          client.max_requests,
          client.window_seconds
        );
      } else {
        result = await tokenBucket(
          apiKey,
          client.max_requests,
          client.window_seconds
        );
      }
    } catch (err) {
      console.error("[RateLimiter] Redis error:", err.message);
      // Fail open if Redis is down
      return next();
    }

    // Set standard rate limit headers
    res.set({
      "X-RateLimit-Limit": client.max_requests,
      "X-RateLimit-Remaining": result.remaining,
      "X-RateLimit-Algorithm": result.algorithm,
      "X-RateLimit-Window": `${client.window_seconds}s`,
    });

    // Log to DB asynchronously (don't block the response)
    if (log) {
      db.query(
        "INSERT INTO request_logs (client_id, endpoint, allowed, remaining) VALUES ($1, $2, $3, $4)",
        [apiKey, req.path, result.allowed, result.remaining]
      ).catch((err) => console.error("[RateLimiter] Log error:", err.message));
    }

    if (!result.allowed) {
      return res.status(429).json({
        error: "Rate limit exceeded",
        retryAfter: `${client.window_seconds}s`,
        algorithm: result.algorithm,
      });
    }

    next();
  };
}

module.exports = { rateLimiter };
