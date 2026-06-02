# Rate Limiter as a Service

A production-grade distributed rate limiting service built with **Node.js**, **Express**, **Redis**, and **PostgreSQL**. Supports two algorithms with atomic Lua scripts to prevent race conditions under concurrent load.

## Features

- **Two algorithms** — Token Bucket (burst-friendly) and Sliding Window (strict)
- **Atomic Redis Lua scripts** — guarantees correctness under high concurrency
- **Client management API** — register, configure, and delete clients via REST
- **Real-time dashboard** — live request metrics, block events, per-client analytics
- **PostgreSQL logging** — persistent request history and analytics
- **Fail-open design** — gracefully allows requests if Redis/DB is temporarily unavailable
- **Docker Compose** — one command to run everything

## Quick Start

```bash
# 1. Clone and start all services
docker-compose up --build

# 2. Start the dashboard (separate terminal)
cd dashboard && npm install && npm run dev

# 3. Open dashboard
open http://localhost:5173
```

## API Reference

### Register a Client
```bash
curl -X POST http://localhost:3000/clients \
  -H "Content-Type: application/json" \
  -d '{
    "name": "payment-service",
    "algorithm": "token_bucket",
    "max_requests": 100,
    "window_seconds": 60
  }'
```

Response:
```json
{
  "client": { "id": "uuid-here", "name": "payment-service", ... },
  "usage": { "header": "X-API-Key", "value": "uuid-here" }
}
```

### Make a Rate-Limited Request
```bash
curl -H "X-API-Key: <your-api-key>" http://localhost:3000/test
```

Response headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 99
X-RateLimit-Algorithm: token_bucket
X-RateLimit-Window: 60s
```

When blocked (HTTP 429):
```json
{
  "error": "Rate limit exceeded",
  "retryAfter": "60s",
  "algorithm": "token_bucket"
}
```

### Other Endpoints
```
GET    /clients          — List all clients
GET    /clients/:id      — Get client details
PATCH  /clients/:id      — Update limits or algorithm
DELETE /clients/:id      — Delete client

GET    /stats            — Overview (24h)
GET    /stats/client/:id — Per-client (last 1 hour)

GET    /health           — Health check
```

## Algorithms

### Token Bucket
Tokens refill at a steady rate (max_requests / window_seconds tokens per second). Allows short bursts up to `max_requests` capacity.

```
Refill rate = max_requests / window_seconds tokens/sec
Request cost = 1 token
Burst allowed = up to max_requests tokens
```

**Use case:** Payment retries, webhook deliveries — where occasional spikes are acceptable.

### Sliding Window
Tracks exact request timestamps in a Redis sorted set. At each request, prunes timestamps older than the window and checks the count.

```
Window = rolling time range (not fixed buckets)
No burst allowance — strictly enforces max_requests per window
```

**Use case:** Fraud detection, login throttling — where strict enforcement matters.

## Why Lua Scripts?

Without atomic operations:
```
Request A: GET tokens → 1 (pass)
Request B: GET tokens → 1 (pass)  ← race condition!
Request A: SET tokens → 0
Request B: SET tokens → 0          ← both got through
```

With Lua (executes atomically on Redis):
```
Request A: [GET → decrement → SET] as one operation
Request B: [GET → 0 → BLOCKED]     ← correctly rejected
```

## Stress Test

```bash
# First register a client with low limits to see blocking in action
node scripts/stress-test.js <api-key>
```

## Tech Stack

| Component | Technology |
|-----------|-----------|
| API Server | Node.js + Express |
| Rate Limit State | Redis (atomic Lua scripts) |
| Persistence | PostgreSQL |
| Dashboard | React + Recharts |
| Containers | Docker + Docker Compose |

## Design Decisions

**Fail-open on infra failure** — If Redis or PostgreSQL are temporarily unavailable, requests are allowed through rather than rejecting all traffic. Availability is prioritized for transient failures; alerts should fire separately.

**In-memory client cache** — Client configs are cached for 30 seconds to avoid a DB query on every request. Cache is invalidated on update.

**Async logging** — Request logs are written to PostgreSQL asynchronously (fire and forget) so DB write latency never affects API response time.
