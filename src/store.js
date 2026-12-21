// What this phone keeps (IndexedDB): "kv" has who I am, how far I've read and the settings; "messages" the whole
// conversation, readable, so it opens at once and without internet. The service worker uses it too.
let opening;
const database = () => opening ??= new Promise((done, fail) => {
  const r = indexedDB.open("uns", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("messages", { keyPath: "id" }); };
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; done(r.result); }; // iOS closes it now and then
  r.onerror = () => { opening = null; fail(r.error); };
});
async function use(store, mode, act) {
  const t = (await database()).transaction(store, mode), r = act(t.objectStore(store));
  return new Promise((done, fail) => { t.oncomplete = () => done(r?.result); t.onerror = t.onabort = () => fail(t.error); });
}
export const get = key => use("kv", "readonly", s => s.get(key));
export const set = (key, value) => use("kv", "readwrite", s => s.put(value, key));
export const allMessages = () => use("messages", "readonly", s => s.getAll());
export const getMessage = id => use("messages", "readonly", s => s.get(id));
export const putMessages = list => use("messages", "readwrite", s => { list.forEach(m => s.put(m)); });
