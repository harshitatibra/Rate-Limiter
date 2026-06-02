const express = require("express");
const { db } = require("../config/db");

const router = express.Router();

// Overall stats
router.get("/", async (req, res) => {
  try {
    const [overview, topClients, recentBlocks, hourlyTrend] =
      await Promise.all([
        db.query(`
          SELECT
            COUNT(*) FILTER (WHERE allowed) AS total_allowed,
            COUNT(*) FILTER (WHERE NOT allowed) AS total_blocked,
            COUNT(*) AS total_requests,
            ROUND(COUNT(*) FILTER (WHERE NOT allowed) * 100.0 / NULLIF(COUNT(*), 0), 1) AS block_rate
          FROM request_logs
          WHERE created_at > NOW() - INTERVAL '24 hours'
        `),

        db.query(`
          SELECT
            c.id, c.name, c.algorithm,
            COUNT(*) AS total_requests,
            COUNT(*) FILTER (WHERE l.allowed = false) AS blocked
          FROM clients c
          LEFT JOIN request_logs l ON l.client_id = c.id
            AND l.created_at > NOW() - INTERVAL '24 hours'
          GROUP BY c.id, c.name, c.algorithm
          ORDER BY total_requests DESC
          LIMIT 5
        `),

        db.query(`
          SELECT l.client_id, c.name, l.endpoint, l.created_at
          FROM request_logs l
          JOIN clients c ON c.id = l.client_id
          WHERE l.allowed = false
          ORDER BY l.created_at DESC
          LIMIT 10
        `),

        db.query(`
          SELECT
            DATE_TRUNC('hour', created_at) AS hour,
            COUNT(*) FILTER (WHERE allowed) AS allowed,
            COUNT(*) FILTER (WHERE NOT allowed) AS blocked
          FROM request_logs
          WHERE created_at > NOW() - INTERVAL '24 hours'
          GROUP BY hour
          ORDER BY hour
        `),
      ]);

    res.json({
      overview: overview.rows[0],
      topClients: topClients.rows,
      recentBlocks: recentBlocks.rows,
      hourlyTrend: hourlyTrend.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Per-client stats
router.get("/client/:id", async (req, res) => {
  try {
    const [summary, trend] = await Promise.all([
      db.query(
        `
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE allowed) AS allowed,
          COUNT(*) FILTER (WHERE NOT allowed) AS blocked
        FROM request_logs
        WHERE client_id = $1
          AND created_at > NOW() - INTERVAL '1 hour'
      `,
        [req.params.id]
      ),

      db.query(
        `
        SELECT
          DATE_TRUNC('minute', created_at) AS minute,
          COUNT(*) FILTER (WHERE allowed) AS allowed,
          COUNT(*) FILTER (WHERE NOT allowed) AS blocked
        FROM request_logs
        WHERE client_id = $1
          AND created_at > NOW() - INTERVAL '1 hour'
        GROUP BY minute
        ORDER BY minute
      `,
        [req.params.id]
      ),
    ]);

    res.json({ summary: summary.rows[0], trend: trend.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
