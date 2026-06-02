const { redis } = require("../config/db");

/**
 * Sliding Window Algorithm
 *
 * Tracks exact timestamps of each request in a sorted set.
 * At each request, removes timestamps older than the window,
 * then checks if count within window exceeds the limit.
 *
 * Stricter than Token Bucket — no burst allowance.
 * Ideal for fraud prevention and abuse detection.
 *
 * Atomic Lua script prevents race conditions between
 * the ZREMRANGEBYSCORE (prune) and ZCARD (count) operations.
 */

const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_requests = tonumber(ARGV[3])
local window_start = now - window_ms

-- Remove requests outside the current window
redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)

-- Count requests in window
local count = redis.call('ZCARD', key)

if count >= max_requests then
  return {0, 0}
end

-- Add current request timestamp
redis.call('ZADD', key, now, now .. '-' .. math.random(1000000))
redis.call('EXPIRE', key, math.ceil(window_ms / 1000) + 1)

local remaining = max_requests - count - 1
return {1, remaining}
`;

async function slidingWindow(clientId, maxRequests, windowSeconds) {
  const key = `sw:${clientId}`;
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  const [allowed, remaining] = await redis.eval(
    SLIDING_WINDOW_SCRIPT,
    1,
    key,
    now,
    windowMs,
    maxRequests
  );

  return {
    allowed: allowed === 1,
    remaining: parseInt(remaining),
    algorithm: "sliding_window",
  };
}

module.exports = { slidingWindow };
