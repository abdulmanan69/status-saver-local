// viewed-library + viewer-save. ISOLATED world: chrome.* APIs + shadow-DOM UI.
// Reads the library that capture.js (MAIN world) fills, from the shared page-origin IndexedDB.
// Everything is free and 100% local: no account, no network. History is kept until the user deletes it,
// unless they choose an auto-clean window in the popup (a local IndexedDB delete, nothing leaves the device).
(() => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  const host = document.createElement("div");
  host.id = "status-saver-root";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
      .launcher { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; display: flex; align-items: center; gap: 8px;
        padding: 10px 16px; border: 0; border-radius: 999px; background: #1daa61; color: #fff; font-size: 14px; font-weight: 600;
        box-shadow: 0 6px 20px rgba(0,0,0,.25); cursor: pointer; }
      .launcher:hover { background: #15924f; }
      .launcher[hidden] { display: none; }
      .save-current { bottom: 72px; background: #fff; color: #111b21; }
      .save-current:hover { background: #f0f2f5; }
      .badge { min-width: 22px; padding: 1px 7px; border-radius: 999px; background: rgba(255,255,255,.25); text-align: center; }
      .overlay { position: fixed; inset: 0; z-index: 2147483001; background: rgba(11,20,26,.72); display: none; }
      .overlay.open { display: flex; align-items: center; justify-content: center; }
      .panel { position: relative; width: min(1100px, 94vw); height: min(780px, 90vh); background: #fff; color: #111b21; border-radius: 16px;
        display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
      header { display: flex; align-items: center; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #e9edef; }
      h1 { margin: 0; font-size: 18px; flex: 1; }
      .sub { font-size: 12px; color: #667781; font-weight: 400; display: block; margin-top: 2px; }
      .seg { display: flex; background: #f0f2f5; border-radius: 999px; padding: 3px; }
      .seg button { border: 0; background: transparent; padding: 6px 14px; border-radius: 999px; font-size: 13px; cursor: pointer; color: #3b4a54; }
      .seg button.on { background: #fff; color: #111b21; font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
      .btn { border: 1px solid #d1d7db; background: #fff; padding: 7px 14px; border-radius: 999px; font-size: 13px; cursor: pointer; color: #111b21; }
      .btn.primary { background: #1daa61; border-color: #1daa61; color: #fff; font-weight: 600; }
      .btn:disabled { opacity: .45; cursor: default; }
      .icon { border: 0; background: transparent; font-size: 22px; cursor: pointer; color: #54656f; padding: 4px 8px; }
      .body { flex: 1; overflow: auto; padding: 8px 20px 24px; }
      .day { margin: 18px 0 10px; font-size: 13px; font-weight: 600; color: #667781; text-transform: uppercase; letter-spacing: .04em; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
      .tile { position: relative; aspect-ratio: 9 / 14; border-radius: 12px; overflow: hidden; background: #e9edef; cursor: pointer; }
      .tile img, .tile video { width: 100%; height: 100%; object-fit: cover; display: block; }
      .tile .meta { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 6px; padding: 24px 8px 8px;
        background: linear-gradient(transparent, rgba(0,0,0,.65)); color: #fff; font-size: 12px; }
      .tile .meta span { flex: 1; }
      .tile .act { border: 0; background: rgba(255,255,255,.92); color: #111b21; border-radius: 999px; width: 28px; height: 28px; cursor: pointer; font-size: 14px; }
      .play { position: absolute; top: 8px; right: 8px; background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 2px 8px; font-size: 11px; }
      .empty, .error { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #54656f; gap: 10px; padding: 24px; }
      .empty strong, .error strong { font-size: 17px; color: #111b21; }
      .skeleton { aspect-ratio: 9 / 14; border-radius: 12px; background: linear-gradient(90deg, #eef1f3 25%, #e2e6e9 37%, #eef1f3 63%); background-size: 400% 100%; animation: sh 1.4s ease infinite; }
      @keyframes sh { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
      .preview { position: fixed; inset: 0; z-index: 2147483002; background: rgba(0,0,0,.92); display: none; align-items: center; justify-content: center; flex-direction: column; gap: 14px; }
      .preview.open { display: flex; }
      .preview img, .preview video { max-width: 92vw; max-height: 80vh; border-radius: 10px; }
      .preview .bar { display: flex; gap: 10px; }
      footer { padding: 10px 20px; border-top: 1px solid #e9edef; font-size: 12px; color: #667781; display: flex; justify-content: space-between; }
      @media (prefers-color-scheme: dark) {
        .panel { background: #111b21; color: #e9edef; } header, footer { border-color: #222d34; }
        .seg { background: #202c33; } .seg button { color: #aebac1; } .seg button.on { background: #2a3942; color: #e9edef; }
        .btn { background: #202c33; border-color: #2a3942; color: #e9edef; } .tile { background: #202c33; }
        .empty strong, .error strong { color: #e9edef; } .skeleton { background: linear-gradient(90deg, #202c33 25%, #2a3942 37%, #202c33 63%); background-size: 400% 100%; }
      }
    </style>
    <button class="launcher save-current" data-testid="ss-save-current" aria-label="Save this status" hidden>
      <span>⬇ Save this status</span>
    </button>
    <button class="launcher" part="launcher" data-testid="ss-launcher" aria-label="Open viewed statuses">
      <span>Viewed statuses</span><span class="badge" data-testid="ss-count">0</span>
    </button>
    <div class="overlay" data-testid="ss-overlay">
      <div class="panel" role="dialog" aria-modal="true" aria-label="Viewed statuses">
        <header>
          <h1>Viewed statuses<span class="sub" data-testid="ss-sub">Saved on this computer only</span></h1>
          <div class="seg" role="tablist">
            <button class="on" data-filter="all" role="tab">All</button>
            <button data-filter="image" role="tab">Photos</button>
            <button data-filter="video" role="tab">Videos</button>
          </div>
          <button class="btn" data-testid="ss-zip">Download zip</button>
          <button class="btn primary" data-testid="ss-save-all">Save all</button>
          <button class="icon" data-testid="ss-close" aria-label="Close">✕</button>
        </header>
        <div class="body" data-testid="ss-body"></div>
        <footer><span data-testid="ss-summary"></span><span>Status Saver Local · 100% offline · not affiliated with WhatsApp or Meta</span></footer>
      </div>
    </div>
    <div class="preview" data-testid="ss-preview">
      <div class="stage"></div>
      <div class="bar">
        <button class="btn primary" data-act="save">Save</button>
        <button class="btn" data-act="delete">Delete</button>
        <button class="btn" data-act="close">Close</button>
      </div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const launcher = $("[data-testid=ss-launcher]"); // not ".launcher" — the quick-save chip shares that class
  const overlay = $(".overlay");
  const body = $(".body");
  const preview = $(".preview");
  let filter = "all";
  let items = [];
  let previewItem = null;
  const objectUrls = new Map();

  const urlFor = (item) => {
    if (!objectUrls.has(item.id)) objectUrls.set(item.id, URL.createObjectURL(item.blob));
    return objectUrls.get(item.id);
  };
  const releaseUrls = () => {
    objectUrls.forEach((u) => URL.revokeObjectURL(u));
    objectUrls.clear();
  };
  const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const dayLabel = (ts) => {
    const d = new Date(ts).setHours(0, 0, 0, 0);
    const today = new Date().setHours(0, 0, 0, 0);
    if (d === today) return "Today";
    if (d === today - DAY_MS) return "Yesterday";
    return new Date(ts).toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
  };
  const fileName = (item) => {
    const d = new Date(item.capturedAt);
    const p = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    const ext = item.kind === "video" ? "mp4" : item.mime.includes("png") ? "png" : "jpg";
    return `status-saver-${stamp}-${item.id.slice(0, 6)}.${ext}`;
  };

  function download(item) {
    const a = document.createElement("a");
    a.href = urlFor(item);
    a.download = fileName(item);
    a.click();
  }

  // Retention is the user's choice (popup). 0 / missing = keep forever (the default).
  async function retentionDays() {
    const { expiryDays } = await chrome.storage.local.get({ expiryDays: 0 });
    return Number(expiryDays) > 0 ? Number(expiryDays) : 0;
  }
  async function prune() {
    const days = await retentionDays();
    if (days > 0) await SSDB.pruneOlderThan(Date.now() - days * DAY_MS);
  }

  async function refreshCount() {
    try {
      $(".badge").textContent = String(await SSDB.count());
    } catch {
      $(".badge").textContent = "!";
    }
  }

  function renderSkeleton() {
    body.innerHTML = `<div class="grid">${'<div class="skeleton"></div>'.repeat(8)}</div>`;
  }

  function render() {
    const shown = items.filter((i) => filter === "all" || i.kind === filter);
    $("[data-testid=ss-save-all]").disabled = shown.length === 0;
    $("[data-testid=ss-zip]").disabled = shown.length === 0;
    const totalBytes = items.reduce((s, i) => s + i.bytes, 0);
    $("[data-testid=ss-summary]").textContent = `${items.length} saved · ${fmtBytes(totalBytes)}`;

    if (items.length === 0) {
      body.innerHTML = `<div class="empty" data-testid="ss-empty"><strong>No statuses yet</strong>
        Open WhatsApp's <b>Status</b> tab and view a photo or video status — it appears here automatically.</div>`;
      return;
    }
    if (shown.length === 0) {
      body.innerHTML = `<div class="empty"><strong>No ${filter === "image" ? "photos" : "videos"} yet</strong>Try the other filter.</div>`;
      return;
    }

    const groups = new Map();
    for (const item of shown.sort((a, b) => b.capturedAt - a.capturedAt)) {
      const label = dayLabel(item.capturedAt);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    }
    body.innerHTML = "";
    for (const [label, group] of groups) {
      const h = document.createElement("div");
      h.className = "day";
      h.textContent = label;
      const grid = document.createElement("div");
      grid.className = "grid";
      for (const item of group) grid.append(tile(item));
      body.append(h, grid);
    }
  }

  function tile(item) {
    const t = document.createElement("div");
    t.className = "tile";
    t.dataset.testid = "ss-tile";
    t.dataset.kind = item.kind;
    const media = document.createElement(item.kind === "video" ? "video" : "img");
    media.src = urlFor(item);
    if (item.kind === "video") {
      media.muted = true;
      media.preload = "metadata";
    } else {
      media.alt = "Status photo";
      media.loading = "lazy";
    }
    t.append(media);
    if (item.kind === "video") {
      const badge = document.createElement("div");
      badge.className = "play";
      badge.textContent = "▶ Video";
      t.append(badge);
    }
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.innerHTML = `<span>${fmtTime(item.capturedAt)} · ${fmtBytes(item.bytes)}</span>`;
    const save = document.createElement("button");
    save.className = "act";
    save.title = "Save";
    save.ariaLabel = "Save";
    save.textContent = "⬇";
    save.addEventListener("click", (e) => {
      e.stopPropagation();
      download(item);
    });
    meta.append(save);
    t.append(meta);
    t.addEventListener("click", () => openPreview(item));
    return t;
  }

  function openPreview(item) {
    previewItem = item;
    const stage = $(".preview .stage");
    stage.innerHTML = "";
    const media = document.createElement(item.kind === "video" ? "video" : "img");
    media.src = urlFor(item);
    if (item.kind === "video") {
      media.controls = true;
      media.autoplay = true;
    }
    stage.append(media);
    preview.classList.add("open");
  }

  function closePreview() {
    preview.classList.remove("open");
    $(".preview .stage").innerHTML = "";
    previewItem = null;
  }

  async function openLibrary() {
    overlay.classList.add("open");
    renderSkeleton();
    try {
      await prune();
      const days = await retentionDays();
      $("[data-testid=ss-sub]").innerHTML = days > 0
        ? `Saved on this computer only · auto-deleted after <b>${days}</b> day${days === 1 ? "" : "s"}`
        : "Saved on this computer only · kept until you delete them";
      releaseUrls();
      items = await SSDB.all();
      render();
    } catch (err) {
      body.innerHTML = `<div class="error" data-testid="ss-error"><strong>Couldn't open your library</strong>
        <span class="msg"></span><button class="btn primary" data-act="retry">Retry</button></div>`;
      body.querySelector(".msg").textContent = String(err?.message ?? err);
      body.querySelector("[data-act=retry]").addEventListener("click", openLibrary);
    }
    refreshCount();
  }

  function closeLibrary() {
    overlay.classList.remove("open");
    closePreview();
    releaseUrls();
  }

  launcher.addEventListener("click", openLibrary);
  $("[data-testid=ss-close]").addEventListener("click", closeLibrary);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeLibrary();
  });
  root.querySelectorAll(".seg button").forEach((b) =>
    b.addEventListener("click", () => {
      filter = b.dataset.filter;
      root.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("on", x === b));
      render();
    }),
  );
  $("[data-testid=ss-zip]").addEventListener("click", async () => {
    const btn = $("[data-testid=ss-zip]");
    btn.disabled = true;
    try {
      const shown = items.filter((i) => filter === "all" || i.kind === filter);
      const blob = await SSZip.zip(shown.map((i) => ({ name: fileName(i), blob: i.blob, mtime: i.capturedAt })));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `status-saver-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    } finally {
      btn.disabled = false;
    }
  });
  $("[data-testid=ss-save-all]").addEventListener("click", async () => {
    // Small gap between downloads: Chrome asks once to allow multiple downloads from this site.
    for (const item of items.filter((i) => filter === "all" || i.kind === filter)) {
      download(item);
      await new Promise((r) => setTimeout(r, 250));
    }
  });
  preview.addEventListener("click", async (e) => {
    const act = e.target?.dataset?.act;
    if (!act && e.target !== preview) return;
    if (act === "save" && previewItem) download(previewItem);
    if (act === "delete" && previewItem) {
      await SSDB.remove(previewItem.id);
      items = items.filter((i) => i.id !== previewItem.id);
      closePreview();
      render();
      refreshCount();
      return;
    }
    if (act === "close" || e.target === preview) closePreview();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (preview.classList.contains("open")) closePreview();
    else if (overlay.classList.contains("open")) closeLibrary();
  });

  // MAIN-world events: new capture → badge; viewer open/closed → show the quick-save chip;
  // saved-current → download the captured file (the MAIN world can't call chrome.* or our UI).
  const saveCurrent = $("[data-testid=ss-save-current]");
  saveCurrent.addEventListener("click", () => {
    window.postMessage({ source: "status-saver-ui", type: "save-current" }, location.origin);
  });
  const KINDS = new Set(["image", "video"]);
  const MAX_BYTES = 100 * 1024 * 1024;
  window.addEventListener("message", async (e) => {
    if (e.source !== window || e.data?.source !== "status-saver") return;
    const msg = e.data;
    if (msg.type === "viewer") saveCurrent.hidden = !msg.active;
    if (msg.type !== "capture") return;
    // The page shares this channel, so validate before storing anything.
    if (!(msg.blob instanceof Blob) || !KINDS.has(msg.kind) || !/^[0-9a-f]{32}$/.test(msg.id)) return;
    if (msg.blob.size === 0 || msg.blob.size > MAX_BYTES) return;
    try {
      let item = await SSDB.get(msg.id); // re-viewing a status never duplicates it
      if (!item) {
        item = {
          id: msg.id,
          kind: msg.kind,
          mime: msg.blob.type || (msg.kind === "video" ? "video/mp4" : "image/jpeg"),
          bytes: msg.blob.size,
          blob: msg.blob,
          capturedAt: Date.now(),
        };
        await SSDB.put(item);
        refreshCount();
      }
      if (msg.download) download(item);
    } catch (err) {
      console.debug("[status-saver] store failed", err);
    }
  });
  // Toolbar popup → "Open library".
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "open-library") openLibrary();
  });

  document.documentElement.append(host);
  prune().finally(refreshCount);
})();
