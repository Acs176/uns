import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { uns } from "./server.js";

const wait = ms => new Promise(r => setTimeout(r, ms));
async function start(t, options = {}) {
  const pushed = [];
  const server = uns({ db: ":memory:", setupCode: "abre", vapid: { subject: "https://x", publicKey: "p", privateKey: "k" }, pushAfter: 60,
    send: async (sub, payload) => { pushed.push({ to: sub.endpoint, ...JSON.parse(payload) }); }, ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.closeAllConnections(); server.close(); });
  const call = async (token, path, body) => {
    const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, ...await r.json() };
  };
  return { base, call, pushed };
}
async function paired(t, options) {
  const s = await start(t, options);
  await s.call("", "/api/create", { setup: "abre", token: "A" });
  await s.call("A", "/api/invite", { id: "inv", card: "cardA" });
  await s.call("", "/api/join", { invite: "inv", token: "B", card: "cardB" });
  return s;
}

test("only the setup code creates the chat, once, and only the invite lets the second one in, once", async t => {
  const { call } = await start(t);
  assert.equal((await call("", "/api/create", { setup: "nope", token: "X" })).status, 403);
  assert.equal((await call("", "/api/create", { setup: "abre", token: "A" })).role, "a");
  assert.equal((await call("", "/api/create", { setup: "abre", token: "X" })).status, 409);
  assert.equal((await call("", "/api/join", { invite: "inv", token: "X", card: "c" })).status, 403); // no invite yet
  await call("A", "/api/invite", { id: "inv", card: "cardA" });
  assert.equal((await call("", "/api/join", { invite: "otra", token: "X", card: "c" })).status, 403);
  const b = await call("", "/api/join", { invite: "inv", token: "B", card: "cardB" });
  assert.deepEqual([b.role, b.card], ["b", "cardA"]);
  assert.equal((await call("", "/api/join", { invite: "inv", token: "X", card: "c" })).status, 403); // a third one
  assert.equal((await call("", "/api/join", { invite: "inv", token: "B", card: "cardB" })).card, "cardA"); // the same phone, again
  assert.equal((await call("", "/api/create", { setup: "abre", token: "A" })).role, "a");
  assert.equal((await call("A", "/api/invite", { id: "inv2", card: "cardA" })).status, 409);
  assert.equal((await call("A", "/api/state")).card, "cardB");
});

test("a stranger gets nothing", async t => {
  const { call } = await paired(t);
  for (const path of ["/api/state", "/api/messages", "/api/events"]) assert.equal((await call("X", path)).status, 401);
  assert.equal((await call("", "/api/messages", { id: "1", body: "x" })).status, 401);
});

test("a message sent twice is kept once, and nobody can take over its id", async t => {
  const { call } = await paired(t);
  const first = await call("A", "/api/messages", { id: "m1", body: "uno" });
  assert.equal((await call("A", "/api/messages", { id: "m1", body: "uno" })).seq, first.seq);
  assert.equal((await call("B", "/api/messages", { id: "m1", body: "dos" })).status, 409);
  await call("B", "/api/messages", { id: "m2", body: "dos" });
  assert.deepEqual((await call("B", "/api/messages?after=0")).messages.map(m => [m.sender, m.body]), [["a", "uno"], ["b", "dos"]]);
  assert.deepEqual((await call("B", `/api/messages?after=${first.seq}`)).messages.map(m => m.id), ["m2"]);
});

test("the marks never go back nor past the last message", async t => {
  const { call } = await paired(t);
  await call("A", "/api/messages", { id: "m1", body: "uno" });
  await call("A", "/api/messages", { id: "m2", body: "dos" });
  await call("B", "/api/marks", { delivered: 2, read: 1 });
  await call("B", "/api/marks", { delivered: 1 });
  assert.deepEqual((await call("A", "/api/state")).marks.b, { delivered: 2, read: 1 });
  await call("B", "/api/marks", { read: 99 });
  assert.deepEqual((await call("A", "/api/state")).marks.b, { delivered: 2, read: 2 });
});

test("a phone that is away gets a push; one that takes the message by itself doesn't; one asleep with its stream open does", async t => {
  const { base, call, pushed } = await paired(t);
  await call("B", "/api/push", { endpoint: "https://push/b", keys: { p256dh: "x", auth: "y" } });
  await call("A", "/api/push", { endpoint: "https://push/a", keys: { p256dh: "x", auth: "y" } });
  await call("A", "/api/messages", { id: "m1", body: "uno" });
  await wait(30);
  assert.deepEqual(pushed.map(p => [p.to, p.id, p.body, p.unread]), [["https://push/b", "m1", "uno", 1]]); // and never to who wrote it

  const stream = await fetch(base + "/api/events", { headers: { Authorization: "Bearer B" } });
  const reader = stream.body.getReader();
  await reader.read();
  const m2 = await call("A", "/api/messages", { id: "m2", body: "dos" });
  await call("B", "/api/marks", { delivered: m2.seq });
  await wait(120);
  assert.equal(pushed.length, 1);

  await call("A", "/api/messages", { id: "m3", body: "x".repeat(5000) }); // asleep: the stream is open but nobody answers
  await wait(120);
  assert.deepEqual(pushed.slice(1).map(p => [p.id, p.body, p.unread]), [["m3", null, 3]]);
  await reader.cancel();
});

test("a word for the dictionary reaches the other phone without ringing, and doesn't count as unread", async t => {
  const { call, pushed } = await paired(t);
  await call("B", "/api/push", { endpoint: "https://push/b", keys: {} });
  await call("A", "/api/messages", { id: "w1", body: "palabra", quiet: true });
  await wait(30);
  assert.equal(pushed.length, 0);
  assert.deepEqual((await call("B", "/api/messages?after=0")).messages.map(m => m.id), ["w1"]);
  await call("A", "/api/messages", { id: "m1", body: "hola" });
  await wait(30);
  assert.deepEqual(pushed.map(p => [p.id, p.unread]), [["m1", 1]]);
});

test("a database from before quiet words keeps its messages", async t => {
  const file = join(mkdtempSync(join(tmpdir(), "uns-")), "old.db"), old = new DatabaseSync(file);
  old.exec(`CREATE TABLE people (role TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, card TEXT, vault TEXT, delivered INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE messages (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, sender TEXT NOT NULL REFERENCES people, body TEXT NOT NULL, at INTEGER NOT NULL);
    INSERT INTO people (role, login) VALUES ('a', '${createHash("sha256").update("A").digest("hex")}');
    INSERT INTO messages (id, sender, body, at) VALUES ('m1', 'a', 'antes', 1);`);
  old.close();
  const { call } = await start(t, { db: file });
  assert.deepEqual((await call("A", "/api/messages?after=0")).messages.map(m => m.body), ["antes"]);
  assert.equal((await call("A", "/api/messages", { id: "w1", body: "x", quiet: true })).seq, 2);
});

test("a push address that is gone is forgotten", async t => {
  let tries = 0;
  const { call } = await paired(t, { send: async () => { tries++; throw Object.assign(new Error("gone"), { statusCode: 410 }); } });
  await call("B", "/api/push", { endpoint: "https://push/b", keys: {} });
  await call("A", "/api/messages", { id: "m1", body: "uno" });
  await wait(30);
  await call("A", "/api/messages", { id: "m2", body: "dos" });
  await wait(30);
  assert.equal(tries, 1);
});

test("a photo or audio comes back byte for byte, only to the two of them, and can't be replaced", async t => {
  const { base, call } = await paired(t);
  const put = (token, id, body) => fetch(`${base}/api/files?id=${id}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
  const fetched = token => fetch(`${base}/api/files?id=f1`, { headers: { Authorization: `Bearer ${token}` } });
  const bytes = Uint8Array.from({ length: 300_000 }, (_, i) => i * 7); // more than a message may weigh
  assert.equal((await put("A", "f1", bytes)).status, 200);
  assert.equal((await put("A", "f1", bytes)).status, 200); // the answer got lost: once more
  assert.equal((await put("B", "f1", new Uint8Array(3))).status, 409);
  assert.deepEqual(new Uint8Array(await (await fetched("B")).arrayBuffer()), bytes);
  assert.equal((await fetched("X")).status, 401);
  assert.equal((await put("X", "f2", bytes)).status, 401);
  assert.equal((await put("A", "f3", new Uint8Array(0))).status, 400);
  assert.equal((await call("B", "/api/files?id=nope")).status, 404);
});
