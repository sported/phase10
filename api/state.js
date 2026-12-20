// Stores the whole game (players, rounds, past games) as one JSON value in a
// single Supabase row (table public.phase10_game, id = "main").
// Needs SUPABASE_URL and SUPABASE_KEY (the anon/publishable key) in Vercel.

const ROW_ID = "main";
const MAX_BYTES = 500000;

function config() {
  return {
    url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
    key: process.env.SUPABASE_KEY,
  };
}

function headers(key, extra) {
  return Object.assign({ apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, extra || {});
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
  const { url, key } = config();
  if (!url || !key) {
    res.status(500).json({ error: "Storage is not connected. Set SUPABASE_URL and SUPABASE_KEY in the Vercel project." });
    return;
  }
  const table = url + "/rest/v1/phase10_game";
  try {
    if (req.method === "GET") {
      const r = await fetch(table + "?id=eq." + ROW_ID + "&select=data", { headers: headers(key) });
      if (!r.ok) throw new Error("storage " + r.status);
      const rows = await r.json();
      res.status(200).json(Array.isArray(rows) && rows[0] && rows[0].data ? rows[0].data : null);
      return;
    }
    if (req.method === "PUT" || req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (e) { body = null; }
      }
      if (!isValid(body) || JSON.stringify(body).length > MAX_BYTES) {
        res.status(400).json({ error: "Invalid game data." });
        return;
      }
      const r = await fetch(table + "?on_conflict=id", {
        method: "POST",
        headers: headers(key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
        body: JSON.stringify([{ id: ROW_ID, data: body, updated_at: new Date().toISOString() }]),
      });
      if (!r.ok) throw new Error("storage " + r.status);
      res.status(200).json({ ok: true });
      return;
    }
    res.setHeader("Allow", "GET, PUT, POST");
    res.status(405).json({ error: "Method not allowed." });
  } catch (e) {
    res.status(502).json({ error: "Couldn't reach storage." });
  }
};
