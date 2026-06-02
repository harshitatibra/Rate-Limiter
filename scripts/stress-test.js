#!/usr/bin/env node
/**
 * Stress test script — demonstrates the rate limiter working.
 * Run: node scripts/stress-test.js <api-key>
 *
 * Fires 20 rapid requests and shows which get through vs blocked.
 */

const API_KEY = process.argv[2];

if (!API_KEY) {
  console.log("Usage: node scripts/stress-test.js <api-key>");
  console.log("\nFirst register a client:");
  console.log(
    `  curl -X POST http://localhost:3000/clients \\`
  );
  console.log(`    -H "Content-Type: application/json" \\`);
  console.log(
    `    -d '{"name":"test","algorithm":"token_bucket","max_requests":10,"window_seconds":60}'`
  );
  process.exit(1);
}

async function fireRequest(i) {
  const res = await fetch("http://localhost:3000/test", {
    headers: { "X-API-Key": API_KEY },
  });

  const data = await res.json();
  const status = res.status === 200 ? "✅ ALLOWED" : "🚫 BLOCKED ";
  const remaining = res.headers.get("x-ratelimit-remaining") ?? "?";
  const algo = res.headers.get("x-ratelimit-algorithm") ?? "?";

  console.log(
    `Request ${String(i).padStart(2, "0")} → ${status}  | Remaining: ${String(remaining).padStart(3)} | Algorithm: ${algo}`
  );
}

async function run() {
  console.log(`\n🚦 Rate Limiter Stress Test`);
  console.log(`   API Key: ${API_KEY.slice(0, 8)}...`);
  console.log(`   Firing 20 requests...\n`);

  for (let i = 1; i <= 20; i++) {
    await fireRequest(i);
    await new Promise((r) => setTimeout(r, 50)); // 50ms between requests
  }

  console.log("\n✓ Done. Check the dashboard at http://localhost:5173");
}

run().catch(console.error);
