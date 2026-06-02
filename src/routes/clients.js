const express = require("express");
const { v4: uuidv4 } = require("uuid");
const { db } = require("../config/db");

const router = express.Router();

// Register a new client
router.post("/", async (req, res) => {
  const {
    name,
    algorithm = "token_bucket",
    max_requests = 100,
    window_seconds = 60,
  } = req.body;

  if (!name) {
    return res.status(400).json({ error: "name is required" });
  }

  if (!["token_bucket", "sliding_window"].includes(algorithm)) {
    return res.status(400).json({
      error: "algorithm must be token_bucket or sliding_window",
    });
  }

  const id = uuidv4();

  try {
    const result = await db.query(
      `INSERT INTO clients (id, name, algorithm, max_requests, window_seconds)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, name, algorithm, max_requests, window_seconds]
    );

    res.status(201).json({
      message: "Client registered",
      client: result.rows[0],
      usage: {
        header: "X-API-Key",
        value: id,
        example: `curl -H "X-API-Key: ${id}" http://localhost:3000/test`,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List all clients
router.get("/", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM clients ORDER BY created_at DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get a specific client
router.get("/:id", async (req, res) => {
  try {
    const result = await db.query("SELECT * FROM clients WHERE id = $1", [
      req.params.id,
    ]);
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Client not found" });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update client config
router.patch("/:id", async (req, res) => {
  const { algorithm, max_requests, window_seconds } = req.body;

  if (algorithm && !["token_bucket", "sliding_window"].includes(algorithm)) {
    return res.status(400).json({ error: "Invalid algorithm" });
  }

  try {
    const result = await db.query(
      `UPDATE clients SET
        algorithm = COALESCE($1, algorithm),
        max_requests = COALESCE($2, max_requests),
        window_seconds = COALESCE($3, window_seconds)
       WHERE id = $4 RETURNING *`,
      [algorithm, max_requests, window_seconds, req.params.id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Client not found" });
    res.json({ message: "Client updated", client: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete client
router.delete("/:id", async (req, res) => {
  try {
    await db.query("DELETE FROM request_logs WHERE client_id = $1", [
      req.params.id,
    ]);
    const result = await db.query(
      "DELETE FROM clients WHERE id = $1 RETURNING id",
      [req.params.id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Client not found" });
    res.json({ message: "Client deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
