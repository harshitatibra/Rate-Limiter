import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";

const API = "";

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color = "#6b6c7b" }) {
  return (
    <div style={styles.card}>
      <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 32, fontWeight: 700, color }}>{value ?? "—"}</div>
      {sub && <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

// ─── Register Client Modal ────────────────────────────────────────────────────
function RegisterModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    name: "",
    algorithm: "token_bucket",
    max_requests: 100,
    window_seconds: 60,
  });
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState(null);

  const submit = async () => {
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      const res = await axios.post(`${API}/clients`, form);
      setCreated(res.data);
      onCreated();
    } catch (err) {
      alert(err.response?.data?.error || "Failed to register client");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <div style={styles.modalHeader}>
          <span style={{ fontWeight: 700, fontSize: 16 }}>Register New Client</span>
          <button onClick={onClose} style={styles.closeBtn}>✕</button>
        </div>

        {created ? (
          <div>
            <div style={{ color: "#4ade80", marginBottom: 12, fontWeight: 600 }}>
              ✓ Client created successfully!
            </div>
            <div style={styles.codeBlock}>
              <div style={{ color: "#ffffff", fontSize: 12, marginBottom: 6 }}>Your API Key:</div>
              <div style={{ color: "#f8fafc", fontFamily: "monospace", wordBreak: "break-all" }}>
                {created.client.id}
              </div>
            </div>
            <div style={styles.codeBlock}>
              <div style={{ color: "#fafcff", fontSize: 12, marginBottom: 6 }}>Usage example:</div>
              <div style={{ color: "#a5f3fc", fontFamily: "monospace", fontSize: 12 }}>
                {`curl -H "X-API-Key: ${created.client.id}" \\\n  http://localhost:3000/test`}
              </div>
            </div>
            <button onClick={onClose} style={styles.primaryBtn}>Done</button>
          </div>
        ) : (
          <div>
            <label style={styles.label}>Client Name</label>
            <input
              style={styles.input}
              placeholder="e.g. payment-service"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <label style={styles.label}>Algorithm</label>
            <select
              style={styles.input}
              value={form.algorithm}
              onChange={(e) => setForm({ ...form, algorithm: e.target.value })}
            >
              <option value="token_bucket">Token Bucket (allows bursts)</option>
              <option value="sliding_window">Sliding Window (strict)</option>
            </select>

            <div style={{ display: "flex", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={styles.label}>Max Requests</label>
                <input
                  type="number"
                  style={styles.input}
                  value={form.max_requests}
                  onChange={(e) => setForm({ ...form, max_requests: +e.target.value })}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={styles.label}>Window (seconds)</label>
                <input
                  type="number"
                  style={styles.input}
                  value={form.window_seconds}
                  onChange={(e) => setForm({ ...form, window_seconds: +e.target.value })}
                />
              </div>
            </div>

            <div style={{ marginTop: 8, padding: "8px 12px", background: "#1e293b", borderRadius: 6, fontSize: 12, color: "#94a3b8" }}>
              → {form.max_requests} requests per {form.window_seconds}s using{" "}
              {form.algorithm === "token_bucket" ? "Token Bucket" : "Sliding Window"}
            </div>

            <button
              onClick={submit}
              disabled={loading}
              style={{ ...styles.primaryBtn, marginTop: 16, opacity: loading ? 0.6 : 1 }}
            >
              {loading ? "Registering..." : "Register Client"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [stats, setStats] = useState(null);
  const [clients, setClients] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [clientStats, setClientStats] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchStats = useCallback(async () => {
    try {
      const [statsRes, clientsRes] = await Promise.all([
        axios.get(`${API}/stats`),
        axios.get(`${API}/clients`),
      ]);
      setStats(statsRes.data);
      setClients(clientsRes.data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error("Failed to fetch stats:", err.message);
    }
  }, []);

  const fetchClientStats = useCallback(async (id) => {
    try {
      const res = await axios.get(`${API}/stats/client/${id}`);
      setClientStats(res.data);
    } catch (err) {
      console.error("Failed to fetch client stats:", err.message);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 5000); // auto-refresh every 5s
    return () => clearInterval(interval);
  }, [fetchStats]);

  useEffect(() => {
    if (selectedClient) fetchClientStats(selectedClient.id);
  }, [selectedClient, fetchClientStats]);

  const hourlyData = stats?.hourlyTrend?.map((r) => ({
    hour: new Date(r.hour).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    allowed: parseInt(r.allowed),
    blocked: parseInt(r.blocked),
  })) ?? [];

  const ov = stats?.overview;

  return (
    <div style={styles.root}>
      {showModal && (
        <RegisterModal
          onClose={() => setShowModal(false)}
          onCreated={fetchStats}
        />
      )}

      {/* Header */}
      <div style={styles.header}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 20, color: "#ffffff"}}>Rate Limiter Dashboard</div>
          <div style={{ fontSize: 12, color: "#e0edff", marginTop: 2 }}>
            Auto-refreshes every 5s {lastUpdated && `· Last updated ${lastUpdated}`}
          </div>
        </div>
        <button onClick={() => setShowModal(true)} style={styles.primaryBtn}>
          + Register Client
        </button>
      </div>

      {/* Overview Cards */}
      <div style={styles.grid4}>
        <StatCard label="Requests (24h)" value={ov?.total_requests ?? 0} color="#babbff" />
        <StatCard label="Allowed" value={ov?.total_allowed ?? 0} color="#4ade80" />
        <StatCard label="Blocked" value={ov?.total_blocked ?? 0} color="#f87171" />
        <StatCard
          label="Block Rate"
          value={ov?.block_rate ? `${ov.block_rate}%` : "0%"}
          sub="last 24 hours"
          color={parseFloat(ov?.block_rate) > 20 ? "#f87171" : "#facc15"}
        />
      </div>

      {/* Charts Row */}
      <div style={styles.grid2}>
        {/* Hourly Trend */}
        <div style={styles.panel}>
          <div style={styles.panelTitle}>Request Volume (24h)</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={hourlyData}>
              <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 11 }} />
              <YAxis tick={{ fill: "#64748b", fontSize: 11 }} />
              <Tooltip contentStyle={{ background: "#292a2d", border: "none", color: "#e2e8f0" }} />
              <Legend />
              <Bar dataKey="allowed" fill="#4ade80" stackId="a" name="Allowed" />
              <Bar dataKey="blocked" fill="#f87171" stackId="a" name="Blocked" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Blocks */}
        <div style={styles.panel}>
          <div style={styles.panelTitle}>Recent Blocked Requests</div>
          {stats?.recentBlocks?.length === 0 && (
            <div style={{ color: "#64748b", fontSize: 13, marginTop: 12 }}>No blocked requests yet</div>
          )}
          {stats?.recentBlocks?.map((b, i) => (
            <div key={i} style={styles.blockRow}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{b.name}</div>
                <div style={{ fontSize: 11, color: "#64748b" }}>{b.endpoint}</div>
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>
                {new Date(b.created_at).toLocaleTimeString()}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Clients Table */}
      <div style={styles.panel}>
        <div style={styles.panelTitle}>Registered Clients</div>
        <table style={styles.table}>
          <thead>
            <tr>
              {["Name", "Algorithm", "Limit", "Window", "Requests (24h)", "Blocked", ""].map((h) => (
                <th key={h} style={styles.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => {
              const clientStat = stats?.topClients?.find((t) => t.id === c.id);
              return (
                <tr
                  key={c.id}
                  style={{
                    ...styles.tr,
                    background: selectedClient?.id === c.id ? "#1e3a5f" : "transparent",
                  }}
                >
                  <td style={styles.td}>
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div style={{ fontSize: 10, color: "#475569", fontFamily: "monospace" }}>
                      {c.id.slice(0, 8)}...
                    </div>
                  </td>
                  <td style={styles.td}>
                    <span style={{
                      ...styles.badge,
                      background: c.algorithm === "token_bucket" ? "#303038" : "#164e63",
                      color: c.algorithm === "token_bucket" ? "#a5b4fc" : "#67e8f9",
                    }}>
                      {c.algorithm === "token_bucket" ? "Token Bucket" : "Sliding Window"}
                    </span>
                  </td>
                  <td style={styles.td}>{c.max_requests} req</td>
                  <td style={styles.td}>{c.window_seconds}s</td>
                  <td style={styles.td}>{clientStat?.total_requests ?? 0}</td>
                  <td style={styles.td}>
                    <span style={{ color: clientStat?.blocked > 0 ? "#f87171" : "#4ade80" }}>
                      {clientStat?.blocked ?? 0}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <button
                      onClick={() => {
                        setSelectedClient(c);
                        fetchClientStats(c.id);
                      }}
                      style={styles.ghostBtn}
                    >
                      Details →
                    </button>
                  </td>
                </tr>
              );
            })}
            {clients.length === 0 && (
              <tr>
                <td colSpan={7} style={{ ...styles.td, textAlign: "center", color: "#475569", padding: "24px 0" }}>
                  No clients registered yet. Click "+ Register Client" to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Per-Client Detail */}
      {selectedClient && clientStats && (
        <div style={styles.panel}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={styles.panelTitle}>
              {selectedClient.name} — Last 1 Hour
            </div>
            <button onClick={() => setSelectedClient(null)} style={styles.ghostBtn}>
              ✕ Close
            </button>
          </div>

          <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
            <StatCard label="Total" value={clientStats.summary?.total} color="#6366f1" />
            <StatCard label="Allowed" value={clientStats.summary?.allowed} color="#4ade80" />
            <StatCard label="Blocked" value={clientStats.summary?.blocked} color="#f87171" />
          </div>

          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={clientStats.trend?.map((t) => ({
              time: new Date(t.minute).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              allowed: parseInt(t.allowed),
              blocked: parseInt(t.blocked),
            }))}>
              <XAxis dataKey="time" tick={{ fill: "#64748b", fontSize: 11 }} />
              <YAxis tick={{ fill: "#64748b", fontSize: 11 }} />
              <Tooltip contentStyle={{ background: "#1e293b", border: "none", color: "#e2e8f0" }} />
              <Legend />
              <Line type="monotone" dataKey="allowed" stroke="#4ade80" dot={false} name="Allowed" />
              <Line type="monotone" dataKey="blocked" stroke="#f87171" dot={false} name="Blocked" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Algorithm Info */}
      <div style={styles.grid2}>
        <div style={{ ...styles.panel}}>
          <div style={{ fontWeight: 700, color: "#ffffff", marginBottom: 8 }}>Token Bucket</div>
          <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>
            Tokens refill at a steady rate. Short bursts are allowed up to the bucket capacity.
            Best for APIs where occasional traffic spikes are acceptable — like payment retries.
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: "#64748b" }}>
            <strong>Atomicity:</strong> Lua script runs HMGET + math + HMSET as a single Redis command — no race conditions.
          </div>
        </div>
        <div style={{ ...styles.panel}}>
          <div style={{ fontWeight: 700, color: "#ffffff", marginBottom: 8 }}>Sliding Window</div>
          <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>
            Tracks exact request timestamps in a Redis sorted set. Strictly enforces the limit
            across any rolling time window. Best for fraud prevention and abuse detection.
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: "#64748b" }}>
            <strong>Atomicity:</strong> ZREMRANGEBYSCORE + ZCARD + ZADD in a single Lua script prevents count drift.
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  root: { maxWidth: 1200, margin: "0 auto", padding: "24px 20px"},
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 },
  grid4: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 },
  grid2: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16, marginBottom: 16 },
  card: { background: "#080a0d", borderRadius: 10, padding: "16px 20px" },
  panel: { background: "#000000", borderRadius: 10, padding: "20px", marginBottom: 16 },
  panelTitle: { fontWeight: 700, fontSize: 14, color: "#94a3b8", marginBottom: 14, textTransform: "uppercase", letterSpacing: "0.05em" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", padding: "8px 12px", fontSize: 12, color: "#64748b", fontWeight: 600, borderBottom: "1px solid #334155" },
  td: { padding: "10px 12px", fontSize: 13, borderBottom: "1px solid #1e3a5f" },
  tr: { cursor: "pointer", transition: "background 0.1s" },
  badge: { padding: "3px 8px", borderRadius: 4, fontSize: 11, fontWeight: 600 },
  blockRow: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #1e3a5f" },
  primaryBtn: { background: "#4d4d51", color: "white", border: "none", borderRadius: 6, padding: "8px 16px", cursor: "pointer", fontWeight: 600, fontSize: 13 },
  ghostBtn: { background: "transparent", color: "#94a3b8", border: "1px solid #334155", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontSize: 12 },
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 },
  modal: { background: "#0d0e10", borderRadius: 12, padding: 24, width: 460, maxWidth: "90vw" },
  modalHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  closeBtn: { background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 },
  label: { display: "block", fontSize: 12, color: "#94a3b8", marginBottom: 4, marginTop: 12, fontWeight: 600 },
  input: { width: "100%", background: "#0f172a", border: "1px solid #334155", borderRadius: 6, padding: "8px 10px", color: "#e2e8f0", fontSize: 13 },
  codeBlock: { background: "#060607", borderRadius: 6, padding: "10px 12px", marginBottom: 10, fontSize: 12 },
};
