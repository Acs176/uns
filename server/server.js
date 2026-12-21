// Uns's server: a mailbox for two people. It keeps sealed messages in order and says when there is something new.
// It never has a key: names, public keys and messages all arrive sealed (src/crypto.js). What it does know: who of the
// two wrote, when, about how long the message is, how big its photo or audio is, and the phones' push addresses.
//
//   node server/server.js      serves on 127.0.0.1:8790 (Caddy goes in front)
//
// Env: SETUP_CODE (needed once, to create the chat; unset = nobody can), DB (default ./data/uns.db), PORT (8790),
//      ORIGINS (CORS, comma separated), VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT (web push; unset = no notifications)
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { sendNotification } from "web-push";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;                          -- "sent" means it is on the disk
CREATE TABLE IF NOT EXISTS people (
  role TEXT PRIMARY KEY CHECK (role IN ('a', 'b')), -- a created the chat, b was invited
  login TEXT NOT NULL UNIQUE,                       -- sha256 of the phone's token
  card TEXT,                                        -- public key and name, sealed with the invite code
  vault TEXT,                                       -- what a new phone needs, sealed with the 12 words
  delivered INTEGER NOT NULL DEFAULT 0,             -- up to which seq it has the other's messages, and has read them
  read INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS invite (one INTEGER PRIMARY KEY CHECK (one = 1), id TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,                          -- made on the phone: sending one twice keeps it once
  sender TEXT NOT NULL REFERENCES people,
  body TEXT NOT NULL,
  at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS files (                  -- the photo or audio of the message with the same id, sealed. It arrives before it
  id TEXT PRIMARY KEY, sender TEXT NOT NULL REFERENCES people, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions (endpoint TEXT PRIMARY KEY, role TEXT NOT NULL REFERENCES people, data TEXT NOT NULL);
`;
const DAY = 86_400_000, PAGE = 500, MAX_BODY = 100_000, MAX_FILE = 16_000_000;
const PUSH_MAX = 3000; // a push carries about 4 KB: a longer message goes without its text, and the app fetches it

class Refused extends Error { constructor(status, code) { super(code); this.status = status; } }
const sha = text => createHash("sha256").update(text).digest("hex");
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const text = (v, max) => { if (typeof v !== "string" || !v || v.length > max) throw new Refused(400, "bad-request"); return v; };
const number = v => { if (!Number.isSafeInteger(v) || v < 0) throw new Refused(400, "bad-request"); return v; };

export function uns({ db: file, setupCode = "", origins = [], vapid = null, pushAfter = 3000, send = sendNotification }) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  // quiet: a word added to the dictionary, not a message. It reaches the other phone, but rings nothing and isn't unread.
  if (!db.prepare("PRAGMA table_info(messages)").all().some(c => c.name === "quiet")) db.exec("ALTER TABLE messages ADD COLUMN quiet INTEGER NOT NULL DEFAULT 0");
  const one = (sql, ...p) => db.prepare(sql).get(...p), all = (sql, ...p) => db.prepare(sql).all(...p), run = (sql, ...p) => db.prepare(sql).run(...p);
  const other = role => role === "a" ? "b" : "a";

  // ---- open apps: one stream each
  const streams = new Set();
  const tell = (event, data = {}, role) => {
    for (const s of streams) if (!role || s.role === role) s.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const beat = setInterval(() => { for (const s of streams) s.res.write(": .\n\n"); }, 20_000);
  beat.unref();
  const marks = () => Object.fromEntries(all("SELECT role, delivered, read FROM people").map(p => [p.role, { delivered: p.delivered, read: p.read }]));

  // ---- notifications: only when the other phone hasn't taken the message by itself. An open stream proves nothing (a phone
  // that fell asleep keeps one for minutes), its "delivered" does.
  const timers = new Set();
  function notifyLater(m) {
    const role = other(m.sender);
    const t = setTimeout(() => { timers.delete(t); notify(m, role).catch(e => console.error("push:", e.message)); }, [...streams].some(s => s.role === role) ? pushAfter : 0);
    timers.add(t);
  }
  async function notify(m, role) {
    const p = one("SELECT delivered, read FROM people WHERE role = ?", role);
    if (!vapid || !p || p.delivered >= m.seq) return;
    const unread = one("SELECT count(*) AS n FROM messages WHERE sender = ? AND seq > ? AND NOT quiet", m.sender, p.read).n;
    const payload = JSON.stringify({ seq: m.seq, id: m.id, sender: m.sender, unread, body: m.body.length <= PUSH_MAX ? m.body : null });
    await Promise.all(all("SELECT endpoint, data FROM subscriptions WHERE role = ?", role).map(async s => {
      try { await send(JSON.parse(s.data), payload, { vapidDetails: vapid, TTL: 7 * 86_400, urgency: "high" }); }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) run("DELETE FROM subscriptions WHERE endpoint = ?", s.endpoint); // uninstalled or turned off
        else console.error("push:", e.statusCode ?? "", e.message);
      }
    }));
  }

  // ---- routes. "me" is the role of whoever asks; the two without it are how one gets a role. Both can be repeated by the
  // same phone: when the answer was lost on the way, trying again must not find the door closed.
  const again = (role, token) => one("SELECT 1 FROM people WHERE role = ? AND login = ?", role, sha(text(token, 200)));
  const open = {
    "POST /api/create"(b) {
      if (!setupCode || !same(text(b.setup, 200), setupCode)) throw new Refused(403, "wrong-setup");
      if (again("a", b.token)) return { role: "a" };
      if (one("SELECT 1 FROM people")) throw new Refused(409, "taken");
      run("INSERT INTO people (role, login) VALUES ('a', ?)", sha(text(b.token, 200)));
      return { role: "a" };
    },
    "POST /api/join"(b) {
      if (again("b", b.token)) return { role: "b", card: one("SELECT card FROM people WHERE role = 'a'").card };
      const invite = one("SELECT id FROM invite WHERE expires > ?", Date.now());
      if (!invite || !same(text(b.invite, 200), invite.id)) throw new Refused(403, "wrong-invite");
      run("INSERT INTO people (role, login, card) VALUES ('b', ?, ?)", sha(text(b.token, 200)), text(b.card, 2000));
      run("DELETE FROM invite");
      tell("joined", {}, "a");
      return { role: "b", card: one("SELECT card FROM people WHERE role = 'a'").card };
    },
  };
  const mine = {
    "GET /api/state": me => {
      const p = one("SELECT vault FROM people WHERE role = ?", me), o = one("SELECT card FROM people WHERE role = ?", other(me));
      return { role: me, vault: p.vault, card: o?.card ?? null, marks: marks() };
    },
    "POST /api/invite"(me, b) {
      if (me !== "a" || one("SELECT 1 FROM people WHERE role = 'b'")) throw new Refused(409, "taken");
      run("UPDATE people SET card = ? WHERE role = 'a'", text(b.card, 2000));
      run("INSERT OR REPLACE INTO invite VALUES (1, ?, ?)", text(b.id, 200), Date.now() + DAY);
      return {};
    },
    "POST /api/vault"(me, b) { run("UPDATE people SET vault = ? WHERE role = ?", text(b.vault, 4000), me); return {}; },
    "GET /api/messages": (me, b, q) => ({ messages: all("SELECT seq, id, sender, body, at FROM messages WHERE seq > ? ORDER BY seq LIMIT ?", number(Number(q.get("after") ?? 0)), PAGE), page: PAGE }),
    "POST /api/messages"(me, b) {
      const id = text(b.id, 64), body = text(b.body, MAX_BODY), quiet = b.quiet === true ? 1 : 0;
      if (run("INSERT INTO messages (id, sender, body, at, quiet) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING", id, me, body, Date.now(), quiet).changes) {
        const m = one("SELECT * FROM messages WHERE id = ?", id);
        tell("message");
        if (!quiet) notifyLater(m);
      }
      const m = one("SELECT seq, sender, at FROM messages WHERE id = ?", id);
      if (m.sender !== me) throw new Refused(409, "taken");
      return { seq: m.seq, at: m.at };
    },
    "POST /api/files"(me, data, q) {
      const id = text(q.get("id"), 64);
      if (!data.length) throw new Refused(400, "bad-request");
      run("INSERT INTO files (id, sender, data) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING", id, me, data);
      if (one("SELECT sender FROM files WHERE id = ?", id).sender !== me) throw new Refused(409, "taken");
      return {};
    },
    "GET /api/files"(me, b, q) {
      const file = one("SELECT data FROM files WHERE id = ?", text(q.get("id"), 64));
      if (!file) throw new Refused(404, "not-found");
      return file.data;
    },
    "POST /api/marks"(me, b) { // they only move forward, and never past the last message
      const last = one("SELECT coalesce(max(seq), 0) AS n FROM messages").n;
      const read = Math.min(number(b.read ?? 0), last), delivered = Math.min(Math.max(number(b.delivered ?? 0), read), last);
      if (run("UPDATE people SET delivered = max(delivered, ?1), read = max(read, ?2) WHERE role = ?3 AND (delivered < ?1 OR read < ?2)", delivered, read, me).changes) tell("marks", marks());
      return {};
    },
    "POST /api/typing"(me) { tell("typing", {}, other(me)); return {}; },
    "POST /api/push"(me, b) {
      if (!/^https:\/\//.test(text(b.endpoint, 1000)) || typeof b.keys !== "object") throw new Refused(400, "bad-request");
      run("INSERT OR REPLACE INTO subscriptions VALUES (?, ?, ?)", b.endpoint, me, JSON.stringify({ endpoint: b.endpoint, keys: b.keys }));
      return {};
    },
  };

  async function bytes(req, max) {
    let size = 0;
    const parts = [];
    for await (const part of req) {
      if ((size += part.length) > max) throw new Refused(413, "too-large");
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
  async function read(req) {
    const sent = await bytes(req, MAX_BODY * 1.1);
    if (!sent.length) return {};
    try { const b = JSON.parse(sent); if (b && typeof b === "object") return b; } catch { /* below */ }
    throw new Refused(400, "bad-request");
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x"), route = `${req.method} ${url.pathname}`;
    if (origins.includes(req.headers.origin)) res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "no-store");
    const answer = (status, body) => {
      const file = body instanceof Uint8Array;
      res.writeHead(status, { "Content-Type": file ? "application/octet-stream" : "application/json" });
      res.end(file ? body : JSON.stringify(body));
    };
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" });
        return res.end();
      }
      if (Object.hasOwn(open, route)) return answer(200, open[route](await read(req)));
      if (route === "GET /api/push-key") return answer(200, { key: vapid?.publicKey ?? null });
      const me = one("SELECT role FROM people WHERE login = ?", sha((req.headers.authorization ?? "").replace(/^Bearer /, "")))?.role;
      if (!me) throw new Refused(401, "unknown");
      if (route === "GET /api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
        res.write(`event: marks\ndata: ${JSON.stringify(marks())}\n\n`);
        const s = { role: me, res };
        streams.add(s);
        tell("presence", { here: true }, other(me));
        if ([...streams].some(x => x.role === other(me))) res.write(`event: presence\ndata: {"here":true}\n\n`);
        return res.on("close", () => { streams.delete(s); if (![...streams].some(x => x.role === me)) tell("presence", { here: false }, other(me)); });
      }
      if (!Object.hasOwn(mine, route)) throw new Refused(404, "not-found");
      const body = route === "POST /api/files" ? await bytes(req, MAX_FILE) : req.method === "POST" ? await read(req) : {};
      return answer(200, mine[route](me, body, url.searchParams));
    } catch (e) {
      if (!(e instanceof Refused)) console.error(route, e);
      if (!res.headersSent) answer(e.status ?? 500, { error: e instanceof Refused ? e.message : "server" });
    }
  });
  server.on("close", () => { clearInterval(beat); timers.forEach(clearTimeout); db.close(); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SETUP_CODE, DB = "data/uns.db", PORT = 8790, ORIGINS = "http://localhost:5180", VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT = "https://github.com" } = process.env;
  const vapid = VAPID_PUBLIC && VAPID_PRIVATE ? { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC, privateKey: VAPID_PRIVATE } : null;
  uns({ db: DB, setupCode: SETUP_CODE, origins: ORIGINS.split(","), vapid }).listen(Number(PORT), "127.0.0.1", () => console.log(`uns on ${PORT}${vapid ? "" : ", no push"}`));
}
