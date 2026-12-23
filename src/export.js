// chat-export (FR-015/FR-016). ISOLATED world. Backs up the OPEN chat to a file on this computer — only when the
// user starts it; nothing is sent anywhere. History comes from the rendered chat: WhatsApp Web keeps ~100 messages on
// the page and swaps them as you scroll, so the exporter scrolls back and collects messages by id (prototype
// 2026-11-23: 26 → 245 unique while the page held 100). A chat ends where WhatsApp Web's synced history ends.
// Free and 100% local: any count or a date range; HTML, CSV, Excel, JSON; photos/videos in a zip. Nothing is uploaded.
(() => {
  const STEP_MS = 900;
  const IDLE_STEPS = 4; // no new messages after this many scrolls at the top → history ends here
  const MSG = '#main [data-testid^="conv-msg-"]';
  const SCROLLER = '#main [data-testid="conversation-panel-messages"]';
  let cancelled = false;

  // ── Parse one rendered message (text only from WhatsApp's own markup; no WhatsApp internals) ──
  // data-pre-plain-text = "[9:41 p.m., 2026-11-20] Name: " — the time/date strings are kept as WhatsApp shows them.
  const PRE = /^\[(.+?),\s*(.+?)\]\s*(.*?):\s*$/;
  function parse(row) {
    const id = row.dataset.testid.slice("conv-msg-".length);
    if (row.querySelector('[data-testid="msg-notification-container"]')) {
      return { id, kind: "system", text: row.innerText.trim() };
    }
    const pre = row.querySelector("[data-pre-plain-text]")?.getAttribute("data-pre-plain-text") ?? "";
    const [, time = "", date = "", sender = ""] = pre.match(PRE) ?? [];
    const quotedEl = row.querySelector('[data-testid="quoted-message"]');
    const textEl = [...row.querySelectorAll('[data-testid="selectable-text"]')].find((t) => !quotedEl?.contains(t));
    const img = [...row.querySelectorAll('img[src^="blob:"]')].find((i) => i.naturalWidth > 120);
    const video = row.querySelector('[data-testid="video-content"]');
    return {
      id,
      kind: img ? "photo" : video ? "video" : "text",
      date,
      time: time || row.querySelector('[data-testid="msg-meta"]')?.innerText.trim() || "",
      sender,
      text: textEl?.innerText ?? "",
      quoted: quotedEl?.innerText.replace(/\s+/g, " ").trim() ?? "",
      mediaUrl: img?.src ?? video?.querySelector("video")?.src ?? null,
    };
  }

  // Dates as WhatsApp prints them: 2026-11-20, 20/11/2026 or 11/20/2026 (US English). ponytail: three numeric
  // shapes cover the locales seen so far; a written-month locale exports fine but can't use the date filter.
  function toDate(s) {
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return new Date(+m[1], m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
    if (!m) return null;
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    const us = navigator.language === "en-US";
    return new Date(y, (us ? m[1] : m[2]) - 1, us ? +m[2] : +m[1]);
  }

  // ── Collect by scrolling back ──
  async function collect({ count, from, onProgress }) {
    const scroller = document.querySelector(SCROLLER);
    const order = []; // chronological, oldest first
    const byId = new Map();
    let idle = 0;
    scroller.scrollTop = scroller.scrollHeight;
    await new Promise((r) => setTimeout(r, STEP_MS));
    while (!cancelled) {
      const visible = [...document.querySelectorAll(MSG)];
      const fresh = [];
      for (const row of visible) {
        const id = row.dataset.testid.slice("conv-msg-".length);
        if (!byId.has(id)) { const m = parse(row); byId.set(id, m); fresh.push(m); }
      }
      // Everything new on the page is older than what we have (we only scroll up), in page order.
      order.unshift(...fresh);
      onProgress(order.length);
      const oldest = order.find((m) => m.date);
      const reachedDate = from && oldest && toDate(oldest.date) && toDate(oldest.date) < from;
      if ((count && order.length >= count) || reachedDate) break;
      idle = fresh.length ? 0 : idle + 1;
      if (idle >= IDLE_STEPS) break;
      scroller.scrollTop = 0;
      await new Promise((r) => setTimeout(r, STEP_MS));
    }
    let out = order;
    if (from) out = out.filter((m) => { const d = m.date && toDate(m.date); return !d || d >= from; });
    if (count) out = out.slice(-count);
    return out;
  }

  // ── Formats ──
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const COLUMNS = ["date", "time", "sender", "kind", "text", "quoted", "media"];
  const rowOf = (m) => [m.date, m.time, m.sender, m.kind, m.text, m.quoted, m.mediaFile ?? ""];

  function html(chat, msgs) {
    const body = msgs.map((m) => m.kind === "system"
      ? `<p class="sys">${esc(m.text)}</p>`
      : `<div class="m"><div class="h"><b>${esc(m.sender || "—")}</b> <span>${esc(m.date)} ${esc(m.time)}</span></div>
         ${m.quoted ? `<blockquote>${esc(m.quoted)}</blockquote>` : ""}
         ${m.mediaFile ? (m.kind === "photo" ? `<img src="${esc(m.mediaFile)}" alt="">` : `<video src="${esc(m.mediaFile)}" controls></video>`) : m.kind !== "text" ? `<i>[${m.kind}]</i>` : ""}
         <div class="t">${esc(m.text).replace(/\n/g, "<br>")}</div></div>`).join("\n");
    return `<!doctype html><meta charset="utf-8"><title>${esc(chat)} — WhatsApp chat</title>
<style>body{font:14px/1.45 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#111b21;background:#efeae2}
h1{font-size:18px}.m{background:#fff;border-radius:10px;padding:8px 12px;margin:8px 0}.h{font-size:12px;color:#667781}.h b{color:#128c7e}
.sys,.meta{text-align:center;font-size:12px;color:#667781}blockquote{margin:4px 0;padding:4px 8px;border-left:3px solid #25d366;background:#f0f2f5;color:#54656f}
img,video{max-width:100%;border-radius:8px;margin-top:4px}.t{white-space:pre-wrap;word-wrap:break-word}</style>
<h1>${esc(chat)}</h1><p class="meta sys-like">${msgs.length} messages · exported ${new Date().toLocaleString()} with Status Saver for WhatsApp Web</p>
${body}`;
  }
  const csv = (msgs) => "﻿" + [COLUMNS, ...msgs.map(rowOf)].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const json = (chat, msgs) => JSON.stringify({ chat, exportedAt: new Date().toISOString(), messages: msgs.map(({ mediaUrl, ...m }) => m) }, null, 2);

  // Minimal .xlsx: one sheet of inline strings inside a stored zip (Excel, Numbers and Sheets open it).
  async function xlsx(msgs) {
    const x = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
    const rows = [COLUMNS, ...msgs.map(rowOf)].map((r, i) => `<row r="${i + 1}">${r.map((v) => `<c t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`).join("")}</row>`).join("");
    const f = (name, text) => ({ name, blob: new Blob([text]), mtime: Date.now() });
    return SSZip.zip([
      f("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
      f("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      f("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Chat" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      f("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
      f("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`),
    ]);
  }

  // ── Run ──
  const safe = (s) => s.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 60) || "chat";
  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  }
  async function run({ format, count, from, media }) {
    cancelled = false;
    const chat = document.querySelector('[data-testid="conversation-info-header-chat-title"]')?.innerText.trim() || "WhatsApp chat";
    const msgs = await collect({ count, from, onProgress: (n) => (status.textContent = `Reading messages… ${n}`) });
    if (cancelled) return (status.textContent = "Export cancelled.");
    const base = `${safe(chat)}-${new Date().toISOString().slice(0, 10)}`;
    const files = [];
    if (media) {
      let i = 0;
      for (const m of msgs.filter((m) => m.mediaUrl)) {
        status.textContent = `Saving photos and videos… ${++i}`;
        try {
          const blob = await fetch(m.mediaUrl).then((r) => r.blob());
          m.mediaFile = `media/${String(i).padStart(4, "0")}.${blob.type.includes("video") ? "mp4" : "jpg"}`;
          files.push({ name: m.mediaFile, blob, mtime: Date.now() });
        } catch { /* media WhatsApp already released — the message keeps its [photo]/[video] marker */ }
      }
    }
    const doc = format === "csv" ? { ext: "csv", blob: new Blob([csv(msgs)], { type: "text/csv" }) }
      : format === "json" ? { ext: "json", blob: new Blob([json(chat, msgs)], { type: "application/json" }) }
      : format === "xlsx" ? { ext: "xlsx", blob: await xlsx(msgs) }
      : { ext: "html", blob: new Blob([html(chat, msgs)], { type: "text/html" }) };
    if (files.length) save(await SSZip.zip([{ name: `${base}.${doc.ext}`, blob: doc.blob, mtime: Date.now() }, ...files]), `${base}.zip`);
    else save(doc.blob, `${base}.${doc.ext}`);
    status.textContent = `Exported ${msgs.length} messages${files.length ? ` and ${files.length} photos/videos` : ""}.`;
    return msgs.length;
  }

  // ── UI: an "Export chat" button while a chat is open, and its dialog ──
  const host = document.createElement("div");
  host.id = "status-saver-export-root";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
      .open-btn { position: fixed; right: 20px; bottom: 176px; z-index: 2147483000; width: 44px; height: 44px; border: 0; border-radius: 50%;
        background: #fff; color: #54656f; font-size: 18px; box-shadow: 0 6px 20px rgba(0,0,0,.25); cursor: pointer; }
      .open-btn[hidden] { display: none; }
      .dlg { position: fixed; right: 76px; bottom: 120px; z-index: 2147483001; width: 320px; display: none; padding: 16px; border-radius: 16px;
        background: #fff; color: #111b21; box-shadow: 0 20px 50px rgba(0,0,0,.35); font-size: 13px; }
      .dlg.open { display: block; }
      h2 { margin: 0 0 4px; font-size: 15px; }
      .note { margin: 0 0 10px; color: #667781; font-size: 12px; }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0; }
      .pro { margin-left: 6px; padding: 1px 6px; border-radius: 999px; background: #ffd666; color: #5c3d00; font-size: 10px; font-weight: 700; }
      .pro[hidden] { display: none; }
      select, input { font: inherit; padding: 3px 6px; }
      input[type=number] { width: 80px; }
      .btns { display: flex; gap: 8px; margin-top: 10px; }
      .btn { flex: 1; border: 0; border-radius: 999px; padding: 8px 12px; background: #1daa61; color: #fff; font-weight: 600; cursor: pointer; }
      .btn.ghost { background: #f0f2f5; color: #111b21; }
      .status { min-height: 18px; margin-top: 8px; color: #54656f; font-size: 12px; }
    </style>
    <button class="open-btn" data-testid="sse-open" aria-label="Export this chat" title="Export this chat" hidden>⤓</button>
    <div class="dlg" data-testid="sse-dialog" role="dialog" aria-label="Export chat">
      <h2>Export this chat</h2>
      <p class="note">Saved as a file on this computer. Nothing is uploaded.</p>
      <div class="row"><span>Messages</span>
        <select data-testid="sse-range"><option value="50">Last 50</option><option value="200">Last 200</option><option value="1000">Last 1,000</option><option value="all">Everything synced</option><option value="date">Since a date…</option></select></div>
      <div class="row" data-testid="sse-date-row" hidden><span>From</span><input type="date" data-testid="sse-from"></div>
      <div class="row"><span>Format</span>
        <select data-testid="sse-format"><option value="html">HTML (web page)</option><option value="csv">CSV</option><option value="xlsx">Excel (.xlsx)</option><option value="json">JSON</option></select></div>
      <div class="row"><span>Include photos and videos</span><input type="checkbox" data-testid="sse-media"></div>
      <div class="btns"><button class="btn" data-act="go" data-testid="sse-go">Export</button><button class="btn ghost" data-act="cancel">Cancel</button></div>
      <div class="status" data-testid="sse-status" aria-live="polite"></div>
    </div>`;
  const $ = (q) => root.querySelector(q);
  const openBtn = $("[data-testid=sse-open]");
  const dlg = $("[data-testid=sse-dialog]");
  const status = $("[data-testid=sse-status]");
  let running = false;

  root.addEventListener("change", (e) => {
    const el = e.target;
    $("[data-testid=sse-date-row]").hidden = $("[data-testid=sse-range]").value !== "date";
  });
  root.addEventListener("click", async (e) => {
    const act = e.target?.closest?.("[data-act]")?.dataset.act;
    if (act === "cancel") { if (running) cancelled = true; else dlg.classList.remove("open"); }
    if (act === "go" && !running) {
      const range = $("[data-testid=sse-range]").value;
      const from = range === "date" ? new Date(`${$("[data-testid=sse-from]").value}T00:00`) : null;
      if (range === "date" && isNaN(from)) return (status.textContent = "Pick a start date.");
      running = true;
      $("[data-testid=sse-go]").disabled = true;
      try {
        await run({
          format: $("[data-testid=sse-format]").value,
          count: range === "all" || range === "date" ? 0 : Number(range),
          from,
          media: $("[data-testid=sse-media]").checked,
        });
      } catch (err) {
        status.textContent = `Export stopped: ${err?.message ?? err}`;
      } finally {
        running = false;
        $("[data-testid=sse-go]").disabled = false;
      }
    }
  });
  openBtn.addEventListener("click", () => {
    dlg.classList.toggle("open");
    status.textContent = "";
  });
  // Show the button only while a chat is open.
  setInterval(() => { openBtn.hidden = !document.querySelector(SCROLLER); if (openBtn.hidden) dlg.classList.remove("open"); }, 1000);

  document.documentElement.append(host);
})();
