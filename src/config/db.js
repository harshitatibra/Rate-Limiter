const Redis = require("ioredis");
const { Pool } = require("pg");

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  retryStrategy: (times) => Math.min(times * 100, 3000),
  maxRetriesPerRequest: 3,
});

redis.on("error", (err) => console.error("[Redis] Error:", err.message));
redis.on("connect", () => console.log("[Redis] Connected"));

const db = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/ratelimiter",
});

db.on("error", (err) => console.error("[DB] Error:", err.message));

async function initDB() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS clients (
      id UUID PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      algorithm VARCHAR(20) NOT NULL DEFAULT 'token_bucket',
      max_requests INTEGER NOT NULL DEFAULT 100,
      window_seconds INTEGER NOT NULL DEFAULT 60,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS request_logs (
      id SERIAL PRIMARY KEY,
      client_id UUID REFERENCES clients(id),
      endpoint VARCHAR(255),
      allowed BOOLEAN NOT NULL,
      remaining INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  console.log("[DB] Tables ready");
}

module.exports = { redis, db, initDB };
