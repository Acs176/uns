// The conversation as the screens see it: one state object, and what can be done with it. Messages are kept on the phone
// first and sent after; whatever fails is tried again when there's internet or the app comes back.
import { useSyncExternalStore } from "react";
import { call, keysOf, pull } from "./api.js";
import { aboutFile, aboutMessage, fromWords, identity, inviteKeys, newEntropy, newInvite, open, openBytes, seal, sealBytes } from "./crypto.js";
import { allMessages, get, getFile, putFile, putMessages, set } from "./store.js";
import { deviceLang } from "./texts.js";

let state = { ready: false, me: null, messages: [], marks: {}, online: false, here: false, typing: false, alerts: false };
let keys = null;
const listeners = new Set();
const update = change => { state = { ...state, ...change }; listeners.forEach(l => l()); };
export const useTalk = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => state);

// sent ones in the server's order, waiting ones after them in the order they were written
const inOrder = list => list.sort((a, b) => (a.seq ?? Infinity) - (b.seq ?? Infinity) || a.at - b.at);
function merge(list) {
  const byId = new Map(state.messages.map(m => [m.id, m]));
  list.forEach(m => byId.set(m.id, m));
  update({ messages: inOrder([...byId.values()]) });
}

async function setMe(change) {
  const me = { ...state.me, ...change };
  await set("me", me);
  keys = keysOf(me);
  update({ me });
}

export async function start() {
  const [me, messages] = [await get("me"), await allMessages()];
  if (me) keys = keysOf(me);
  update({ me: me ?? null, messages: inOrder(messages), ready: true });
  navigator.storage?.persist?.();
  document.addEventListener("visibilitychange", () => document.hidden ? leave() : arrive());
  addEventListener("online", arrive);
  arrive();
}

// ---------- the first time ----------
// The random bytes are kept before asking the server: if its answer gets lost, trying again is the same phone.
async function draft() {
  const entropy = await get("draft") ?? newEntropy();
  await set("draft", entropy);
  return entropy;
}
const keepVault = async ({ name, lang, peer }) => call(keys.token, "/vault", { vault: seal(keys.vaultKey, { name, lang, peer }, "vault") });

export async function createChat(setup, name) {
  const entropy = await draft();
  const { role } = await call(null, "/create", { setup, token: identity(entropy).token });
  await setMe({ entropy, role, name, lang: deviceLang });
  await keepVault(state.me);
  arrive();
}

export async function invite() {
  const code = newInvite(), { id, key } = inviteKeys(code);
  await call(keys.token, "/invite", { id, card: seal(key, { pub: keys.pub, name: state.me.name }, "card a") });
  await setMe({ invite: code });
}

export async function join(code, name) {
  const entropy = await draft(), id = identity(entropy), { id: inviteId, key } = inviteKeys(code);
  const { role, card } = await call(null, "/join", { invite: inviteId, token: id.token, card: seal(key, { pub: id.pub, name }, "card b") });
  const peer = open(key, card, "card a"); // fails if the server put another key in its place
  await setMe({ entropy, role, name, lang: deviceLang, peer });
  await keepVault(state.me);
  arrive();
}

// the one who invited, once the other is in
async function meetPeer() {
  if (!state.me?.invite || state.me.peer) return;
  const { card } = await call(keys.token, "/state");
  if (!card) return;
  await setMe({ peer: open(inviteKeys(state.me.invite).key, card, "card b"), invite: undefined });
  await keepVault(state.me);
}

export async function restore(words) {
  const entropy = fromWords(words);
  if (!entropy) throw new Error("wrong-words");
  const id = identity(entropy), { role, vault } = await call(id.token, "/state");
  await setMe({ entropy, role, wordsKept: true, lang: deviceLang, ...open(id.vaultKey, vault, "vault") });
  arrive();
}

export const wordsKept = () => setMe({ wordsKept: true });

// ---------- sending ----------
// Besides messages, the two of them send corrections (kind "fix") and words for their dictionary (kind "word", quiet: it
// rings nothing). All go the same way, sealed, so the server can't tell them apart. The bytes of a photo or an audio go
// before their message, on their own: when the message arrives, they are already there to fetch.
// "re" is the message they answer to, if any.
export const send = (text, re) => post({ text, re });
export const sendFix = (of, text) => post({ kind: "fix", of, text });
export const sendWord = (es, de, as) => post({ kind: "word", es, de, as }, true);
export const react = (of, emoji) => post({ kind: "react", of, emoji }, !emoji); // without emoji it is taken back
export const sendPhoto = ({ bytes, w, h }, re) => post({ kind: "photo", w, h, re }, false, bytes);
export const sendAudio = ({ bytes, type, secs, peaks }, re) => post({ kind: "audio", type, secs, peaks, re }, false, bytes);
// A sticker goes up once, when one of them adds it (kind "stock", quiet); sending it only says which one ("file") and
// who added it ("by").
export const addSticker = ({ bytes, type, w, h }) => post({ kind: "stock", type, w, h }, true, bytes);
export const removeSticker = of => post({ kind: "unstock", of }, true);
export const sendSticker = ({ id, mine, type, w, h }, re) => post({ kind: "sticker", file: id, by: roleOf(mine), type, w, h, re });
const roleOf = mine => mine ? keys.role : keys.role === "a" ? "b" : "a";
async function post(content, quiet = false, file) {
  const m = { id: crypto.randomUUID(), mine: true, seq: null, at: Date.now(), ...quiet && { quiet }, ...content };
  if (file) await putFile(m.id, file);
  await putMessages([m]); // on the phone before anything else
  merge([m]);
  told = 0; // what's typed next is news again
  flush();
}

let flushing = false;
async function flush() {
  if (flushing || !keys?.key) return;
  flushing = true;
  try {
    for (let m; (m = state.messages.find(x => x.seq === null));) {
      const { id, mine, seq: _, quiet, ...content } = m;
      const file = carriesFile(m) && await getFile(id);
      if (file) await call(keys.token, `/files?id=${id}`, sealBytes(keys.key, file, aboutFile(keys.role, id)));
      const { seq } = await call(keys.token, "/messages", { id, body: seal(keys.key, content, aboutMessage(keys.role, id)), ...quiet && { quiet } });
      await putMessages([{ ...m, seq }]);
      merge([{ ...m, seq }]);
    }
  } catch { /* they wait for the next try */ }
  flushing = false;
}

const carriesFile = m => m.kind === "photo" || m.kind === "audio" || m.kind === "stock";
export const isMedia = m => m.kind === "photo" || m.kind === "audio" || m.kind === "sticker"; // a message with something to see or hear
// the photo, audio or sticker of a message: from the phone, or from the server the first time
export async function fileOf(m) {
  const id = m.file ?? m.id;
  let bytes = await getFile(id);
  if (!bytes) {
    const r = await call(keys.token, `/files?id=${encodeURIComponent(id)}`, undefined, { raw: true });
    bytes = openBytes(keys.key, new Uint8Array(await r.arrayBuffer()), aboutFile(m.by ?? roleOf(m.mine), id));
    await putFile(id, bytes);
  }
  return new Blob([bytes], { type: m.kind === "photo" ? "image/jpeg" : m.type });
}

let told = 0;
export function typing() {
  if (Date.now() - told < 2500) return;
  told = Date.now();
  call(keys.token, "/typing", {}).catch(() => {});
}

// ---------- receiving ----------
let pulling = null, again = false;
async function receive() { // one at a time; asked for meanwhile, it goes once more
  if (!keys?.key) return;
  if (pulling) { again = true; return pulling; }
  pulling = (async () => {
    do { again = false; merge(await pull(keys)); await markRead(); } while (again); // one may come in while marking the last
  })().finally(() => { pulling = null; });
  return pulling;
}

async function markRead() {
  if (document.hidden || !state.me?.peer) return;
  const last = state.messages.findLast(m => !m.mine)?.seq ?? 0;
  if (last > (state.marks[keys.role]?.read ?? 0)) await call(keys.token, "/marks", { read: last });
}

async function clearNotifications() {
  navigator.clearAppBadge?.().catch(() => {});
  const shown = await (await navigator.serviceWorker?.getRegistration())?.getNotifications?.();
  shown?.forEach(n => n.close());
}

let line = null, retry = 0, retryTimer, typingTimer;
async function arrive() {
  if (document.hidden || !keys) return;
  clearNotifications().catch(() => {});
  navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); // a new version, if there is one
  merge(await allMessages()); // what the service worker took while the app was away
  connect();
}
function leave() { // the stream closes, so from here on the server sends notifications
  clearTimeout(retryTimer);
  line?.abort();
  line = null;
  update({ online: false, here: false, typing: false });
}

async function connect() {
  if (line) { receive().catch(() => {}); return flush(); }
  clearTimeout(retryTimer);
  const mine = line = new AbortController();
  let quiet;
  const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => mine.abort(), 45_000); }; // the server says something every 20
  try {
    alive();
    const r = await call(keys.token, "/events", undefined, { signal: mine.signal, raw: true });
    retry = 0;
    update({ online: true });
    meetPeer().then(receive).then(flush).catch(() => {});
    if (canNotify() && Notification.permission === "granted") subscribe().catch(() => {}); // the phone changes its address now and then
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      alive();
      const parts = (rest + value).split("\n\n");
      rest = parts.pop();
      for (const part of parts) {
        const [, event, data] = part.match(/^event: (.*)\ndata: (.*)$/) ?? [];
        if (event) heard(event, JSON.parse(data));
      }
    }
  } catch { /* offline, or closed on purpose */ }
  clearTimeout(quiet);
  if (line !== mine) return; // left, or another one is already open
  line = null;
  update({ online: false, here: false, typing: false });
  retryTimer = setTimeout(connect, Math.min(1000 * 2 ** retry++, 15_000));
}

function heard(event, data) {
  if (event === "marks") update({ marks: data });
  if (event === "presence") update({ here: data.here, ...!data.here && { typing: false } });
  if (event === "message") { update({ typing: false }); receive().catch(() => {}); }
  if (event === "joined") meetPeer().catch(() => {});
  if (event === "typing") {
    update({ typing: true });
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => update({ typing: false }), 4000);
  }
}

// ---------- notifications ----------
export const canNotify = () => "PushManager" in window && "Notification" in window;
export async function notifyMe() {
  if (await Notification.requestPermission() === "granted") await subscribe();
}
async function subscribe() { // "alerts" is true only once the server knows where to send them
  const { key } = await call(null, "/push-key");
  if (!key) throw new Error("no-push");
  const bytes = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await call(keys.token, "/push", sub.toJSON());
  update({ alerts: true });
}
