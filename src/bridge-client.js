// SSDB for the WhatsApp Web content script: same API as src/db.js, but every call is an RPC to the
// hidden bridge.html iframe, which owns the library in the extension's own origin (FR-007). That is
// what lets the website /viewer read the same library without WhatsApp Web being open.
var SSDB = (() => {
  const BRIDGE = chrome.runtime.getURL("bridge.html");
  const ORIGIN = new URL(BRIDGE).origin;
  const pending = new Map();
  let nextId = 1;

  const ready = new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.src = BRIDGE;
    frame.hidden = true;
    frame.onload = () => resolve(frame.contentWindow);
    frame.onerror = () => reject(new Error("Library bridge failed to load"));
    document.documentElement.append(frame);
  });

  window.addEventListener("message", (e) => {
    if (e.origin !== ORIGIN || e.data?.source !== "status-saver-bridge") return;
    const call = pending.get(e.data.rid);
    if (!call) return;
    pending.delete(e.data.rid);
    e.data.error ? call.reject(new Error(e.data.error)) : call.resolve(e.data.result);
  });

  async function rpc(op, ...args) {
    const win = await ready;
    const rid = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(rid, { resolve, reject });
      win.postMessage({ source: "status-saver-client", rid, op, args }, ORIGIN);
    });
  }

  return Object.fromEntries(
    ["has", "get", "put", "all", "count", "remove", "pruneOlderThan"].map((op) => [op, (...a) => rpc(op, ...a)]),
  );
})();
