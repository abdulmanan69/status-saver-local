// Local "Viewed statuses" library — IndexedDB in the extension's own origin. Loaded ONLY by
// bridge.html (the single owner); content scripts reach it through src/bridge-client.js.
var SSDB = (() => {
  const NAME = "status-saver-library";
  const STORE = "statuses";
  // v2: v1 could be left store-less if anything opened the DB name first (an unversioned open
  // creates an empty v1). The upgrade now creates the store whenever it is missing.
  const VERSION = 2;
  let dbPromise;

  function open() {
    dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        if (req.result.objectStoreNames.contains(STORE)) return;
        const store = req.result.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("capturedAt", "capturedAt");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  // Runs fn(store) in one transaction; resolves with the request's result once the tx commits.
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }

  return {
    has: (id) => tx("readonly", (s) => s.getKey(id)).then((k) => k !== undefined),
    get: (id) => tx("readonly", (s) => s.get(id)),
    put: (record) => tx("readwrite", (s) => s.put(record)),
    all: () => tx("readonly", (s) => s.getAll()),
    count: () => tx("readonly", (s) => s.count()),
    remove: (id) => tx("readwrite", (s) => s.delete(id)),
    pruneOlderThan: (ts) =>
      tx("readwrite", (s) => {
        const cursorReq = s.index("capturedAt").openCursor(IDBKeyRange.upperBound(ts));
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };
        return null;
      }),
  };
})();
