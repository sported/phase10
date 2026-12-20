// Stores the whole game (players, rounds, past games) as one JSON value in
// Upstash Redis. Add the store from Vercel: Project > Storage > Upstash Redis.
// Vercel then sets KV_REST_API_URL and KV_REST_API_TOKEN for you.

const KEY = "phase10-game";
const MAX_BYTES = 500000;

function config() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
  };
}

async function redis(cmd) {
  const { url, token } = config();
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("storage " + r.status);
  return r.json();
}

function isValid(b) {
  return (
    b && typeof b === "object" && !Array.isArray(b) &&
    Array.isArray(b.players) && b.players.length <= 6 &&
    b.players.every((p) => typeof p === "string" && p.length <= 40) &&
    Array.isArray(b.rounds) &&
    (b.history === undefined || Array.isArray(b.history))
  );
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const { url, token } = config();
  if (!url || !token) {
    res.status(500).json({ error: "Storage is not connected. Add an Upstash Redis store to this Vercel project." });
    return;
  }
  try {
    if (req.method === "GET") {
      const out = await redis(["GET", KEY]);
      res.status(200).json(out.result ? JSON.parse(out.result) : null);
      return;
    }
    if (req.method === "PUT" || req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (e) { body = null; }
      }
      const text = isValid(body) ? JSON.stringify(body) : "";
      if (!text || text.length > MAX_BYTES) {
        res.status(400).json({ error: "Invalid game data." });
        return;
      }
      await redis(["SET", KEY, text]);
      res.status(200).json({ ok: true });
      return;
    }
    res.setHeader("Allow", "GET, PUT, POST");
    res.status(405).json({ error: "Method not allowed." });
  } catch (e) {
    res.status(502).json({ error: "Couldn't reach storage." });
  }
};
