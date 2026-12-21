// The server, and taking the new messages from it. Used by the app and by the service worker.
import { aboutMessage, identity, messageKey, open } from "./crypto.js";
import { get, putMessages, set } from "./store.js";

export const API = (import.meta.env.VITE_API ?? "") + "/api";
export async function call(token, path, body, options) {
  const file = body instanceof Uint8Array;
  const r = await fetch(API + path, {
    method: body ? "POST" : "GET", body: file ? body : body && JSON.stringify(body),
    headers: { ...token && { Authorization: `Bearer ${token}` }, ...body && { "Content-Type": file ? "application/octet-stream" : "application/json" } }, ...options,
  });
  if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error ?? "server"), { status: r.status });
  return options?.raw ? r : r.json();
}

// my keys, worked out once from what is stored (kv "me": entropy, role, name, lang, peer)
export function keysOf(me) {
  const id = identity(me.entropy);
  return { ...id, role: me.role, key: me.peer && messageKey(id, me.peer.pub) };
}

// everything after the last one I have, opened and kept, and the server told that it arrived
export async function pull(keys) {
  const fresh = [];
  let last = await get("last") ?? 0;
  for (;;) {
    const { messages, page } = await call(keys.token, `/messages?after=${last}`);
    if (!messages.length) break;
    const opened = messages.map(m => {
      const base = { id: m.id, seq: m.seq, mine: m.sender === keys.role, at: m.at };
      try { const { at, ...content } = open(keys.key, m.body, aboutMessage(m.sender, m.id)); return { ...base, ...content, at }; }
      catch { return { ...base, broken: true }; }
    });
    last = messages.at(-1).seq;
    await putMessages(opened);
    await set("last", last);
    fresh.push(...opened);
    if (messages.length < page) break;
  }
  if (fresh.some(m => !m.mine)) await call(keys.token, "/marks", { delivered: last });
  return fresh;
}
