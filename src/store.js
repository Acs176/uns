// What this phone keeps (IndexedDB): "kv" has who I am, how far I've read and the settings; "messages" the whole
// conversation, readable, so it opens at once and without internet. The service worker uses it too. Photos and audios, as bytes by
// message id, have a database of their own.
function database(name, create) {
  let opening;
  const connect = () => opening ??= new Promise((done, fail) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => create(r.result);
    r.onsuccess = () => { r.result.onclose = () => { opening = null; }; done(r.result); }; // iOS closes it now and then
    r.onerror = () => { opening = null; fail(r.error); };
  });
  return async (store, mode, act) => {
    const t = (await connect()).transaction(store, mode), r = act(t.objectStore(store));
    return new Promise((done, fail) => { t.oncomplete = () => done(r?.result); t.onerror = t.onabort = () => fail(t.error); });
  };
}
const use = database("uns", db => { db.createObjectStore("kv"); db.createObjectStore("messages", { keyPath: "id" }); });
export const get = key => use("kv", "readonly", s => s.get(key));
export const set = (key, value) => use("kv", "readwrite", s => s.put(value, key));
export const allMessages = () => use("messages", "readonly", s => s.getAll());
export const getMessage = id => use("messages", "readonly", s => s.get(id));
export const putMessages = list => use("messages", "readwrite", s => { list.forEach(m => s.put(m)); });

const useFiles = database("uns-files", db => db.createObjectStore("files"));
export const getFile = id => useFiles("files", "readonly", s => s.get(id));
export const putFile = (id, bytes) => useFiles("files", "readwrite", s => s.put(bytes, id));
