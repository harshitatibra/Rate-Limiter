require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { initDB } = require("./config/db");
const { rateLimiter } = require("./middleware/rateLimiter");
const clientRoutes = require("./routes/clients");
const statsRoutes = require("./routes/stats");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health check (no rate limiting)
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Client management (no rate limiting on admin routes)
app.use("/clients", clientRoutes);

// Analytics
app.use("/stats", statsRoutes);

// Demo endpoint — protected by rate limiter
app.use("/test", rateLimiter());
app.get("/test", (req, res) => {
  res.json({
    message: "Request allowed!",
    remaining: res.getHeader("X-RateLimit-Remaining"),
    algorithm: res.getHeader("X-RateLimit-Algorithm"),
  });
});

// Mount rate limiter on any /api/* routes
// This is how external apps would use this service
app.use("/api", rateLimiter());
app.get("/api/ping", (req, res) => {
  res.json({ pong: true });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("[Server] Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`[Server] Rate Limiter running on http://localhost:${PORT}`);
      console.log(`[Server] Dashboard: http://localhost:5173`);
    });
  } catch (err) {
    console.error("[Server] Failed to start:", err.message);
    process.exit(1);
  }
}

start();
