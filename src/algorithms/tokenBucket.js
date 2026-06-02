const { redis } = require("../config/db");

/**
 * Token Bucket Algorithm
 *
 * Tokens refill at a steady rate up to a max capacity.
 * Each request consumes one token. If no tokens remain, request is rejected.
 * Allows short bursts (up to max capacity) while enforcing average rate.
 *
 * Implemented with a Lua script to ensure atomicity — prevents race conditions
 * where two simultaneous requests both pass the token check.
 */

const TOKEN_BUCKET_SCRIPT = `
local key = KEYS[1]
local max_tokens = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])   -- tokens per second
local now = tonumber(ARGV[3])           -- current time in ms

local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(bucket[1])
local last_refill = tonumber(bucket[2])

if tokens == nil then
  -- First request: initialize bucket
  tokens = max_tokens - 1
  redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
  redis.call('EXPIRE', key, 3600)
  return {1, tokens}
end

-- Refill tokens based on elapsed time
local elapsed_seconds = (now - last_refill) / 1000
local new_tokens = math.floor(elapsed_seconds * refill_rate)

if new_tokens > 0 then
  tokens = math.min(max_tokens, tokens + new_tokens)
  last_refill = now
end

if tokens <= 0 then
  redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
  redis.call('EXPIRE', key, 3600)
  return {0, 0}
end

tokens = tokens - 1
redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
redis.call('EXPIRE', key, 3600)
return {1, tokens}
`;

async function tokenBucket(clientId, maxRequests, windowSeconds) {
  const key = `tb:${clientId}`;
  const refillRate = maxRequests / windowSeconds; // tokens per second
  const now = Date.now();

  const [allowed, remaining] = await redis.eval(
    TOKEN_BUCKET_SCRIPT,
    1,
    key,
    maxRequests,
    refillRate,
    now
  );

  return {
    allowed: allowed === 1,
    remaining: parseInt(remaining),
    algorithm: "token_bucket",
  };
}

module.exports = { tokenBucket };
