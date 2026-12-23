// bridge.html — the library's single owner, in the extension's origin. Embedded hidden by the
// WhatsApp Web content script, which talks to it over postMessage. All data lives in this origin's
// IndexedDB and never leaves the computer. Everything is free: no account, no network, no expiry cap.
// Only WhatsApp Web may reach it; retention is whatever the user chose (default: keep until deleted).
const ALLOWED_OPS = {
  "https://web.whatsapp.com": new Set(["has", "get", "put", "all", "count", "remove", "pruneOlderThan"]),
};
const DAY_MS = 24 * 60 * 60 * 1000;

// Optional, user-chosen auto-clean. 0 / missing = keep forever (the default). Pure local IndexedDB delete.
const pruned = chrome.storage.local
  .get({ expiryDays: 0 })
  .then(async ({ expiryDays }) => {
    if (!expiryDays || expiryDays <= 0) return; // keep until the user deletes
    await SSDB.pruneOlderThan(Date.now() - expiryDays * DAY_MS);
  })
  .catch(() => {});

addEventListener("message", async (e) => {
  const msg = e.data;
  if (msg?.source !== "status-saver-client") return;
  const reply = (body) => e.source.postMessage({ source: "status-saver-bridge", rid: msg.rid, ...body }, e.origin);
  if (!ALLOWED_OPS[e.origin]?.has(msg.op)) return reply({ error: "not allowed" });
  try {
    await pruned;
    const fn = SSDB[msg.op];
    reply({ result: await fn(...(msg.args ?? [])) });
  } catch (err) {
    reply({ error: String(err?.message ?? err) });
  }
});
