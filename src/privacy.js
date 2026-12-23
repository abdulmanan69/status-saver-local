// privacy-mode. ISOLATED world, CSS only: WhatsApp Web's content is blurred on screen — nothing is
// read, stored or sent. All features are free and always on: blur names, photos, previews, messages and media,
// hover to reveal, Alt+Z, per-element toggles, intensity, keep the last N clear, panic overlay, PIN lock +
// auto-lock, schedule, notification privacy.
// Never touches WhatsApp's protocol (no presence / receipt / deleted-message features).
(() => {
  // Every WhatsApp Web hook in one place (NFR-003). data-testid first; the self-check names whatever stops matching.
  // A target is only checked where it can exist (`where`): message selectors need an open chat.
  const TARGETS = {
    names: { label: "Names", sel: ['#pane-side [data-testid="cell-frame-title"]', '[data-testid="conversation-info-header-chat-title"]', '#main [data-testid="author"]'] },
    photos: { label: "Profile photos", sel: ['#pane-side [data-testid="cell-frame-container"] > :first-child', '[data-testid="conversation-header-avatar"]'] },
    previews: { label: "Message previews", sel: ['#pane-side [data-testid="cell-frame-secondary"]'] },
    messages: { label: "Messages", where: "#main", sel: ['#main [data-testid="selectable-text"]', '#main [data-testid="quoted-message"]'] },
    media: { label: "Photos & videos", where: "#main", sel: ['#main [data-testid="msg-container"] img', '#main [data-testid="msg-container"] video', '#main [data-testid="video-content"]', '[data-testid="drawer-right"] img'] },
    input: { label: "Typing box", where: "#main", sel: ['[data-testid="conversation-compose-box-input"]'] },
  };
  const ROW = '#main [data-testid="conversation-panel-messages"] [role="row"]';
  const MSG = '#main [data-testid^="conv-msg-"]'; // one per message; rows are NOT siblings, so last-N is marked in JS
  const HOVER_SCOPES = ['#pane-side [role="row"]', ROW, '#main [data-testid="conversation-header"]', "#main footer"];
  const DEFAULT_ELS = { names: true, photos: true, previews: true, messages: true, media: true, input: false };
  const DEFAULTS = { on: false, els: DEFAULT_ELS, intensity: 8, lastN: 0, notif: false, schedule: { on: false, from: "09:00", to: "18:00" }, autoLockMin: 0, pin: null };
  const MAX_TRIES = 5;
  const COOLDOWN_MS = 30_000;

  let s = structuredClone(DEFAULTS);
  const isPro = true; // everything is free — blur is always available
  let tries = 0;
  let lastActive = Date.now();

  // ── Settings ──
  const load = async () => {
    const { privacy } = await chrome.storage.local.get("privacy");
    s = { ...structuredClone(DEFAULTS), ...privacy, els: { ...DEFAULT_ELS, ...privacy?.els }, schedule: { ...DEFAULTS.schedule, ...privacy?.schedule } };
  };
  const save = (patch) => chrome.storage.local.set({ privacy: { ...s, ...patch } }); // storage.onChanged re-applies
  const proOnly = () => false; // no paywall: kept as a harmless no-op so any leftover branch does nothing

  // Settings apply as stored — every control is free.
  const effective = () => s;
  const minutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  function scheduledOn(e) {
    if (!e.schedule.on) return false;
    const now = new Date().getHours() * 60 + new Date().getMinutes();
    const [a, b] = [minutes(e.schedule.from), minutes(e.schedule.to)];
    return a <= b ? now >= a && now < b : now >= a || now < b; // overnight window
  }

  // ── Blur stylesheet ──
  const style = document.createElement("style");
  style.id = "status-saver-privacy";
  function apply() {
    const e = effective();
    const on = e.on || scheduledOn(e);
    const sels = Object.entries(TARGETS).filter(([k]) => e.els[k]).flatMap(([, t]) => t.sel);
    let css = "";
    if (on && sels.length) {
      css += `${sels.join(",")} { filter: blur(${e.intensity}px) !important; transition: filter .15s; }\n`;
      // Reveal by hovering the whole chat row / message row / header: WhatsApp lays click layers over the text itself.
      css += `${sels.map((x) => `${x}:hover`).join(",")}, ${HOVER_SCOPES.map((h) => `${h}:hover *`).join(",")} { filter: none !important; }\n`;
      if (e.lastN > 0) {
        const clear = [...TARGETS.messages.sel, ...TARGETS.media.sel].map((x) => `#main [data-ss-clear] ${x.replace(/^#main /, "")}`); // #main: must outrank the #main blur rule
        css += `${clear.join(",")} { filter: none !important; }\n`;
      }
    }
    style.textContent = css;
    clearN = on && e.lastN > 0 ? e.lastN : 0;
    markLast();
    // Read by privacy-main.js (MAIN world) — the only shared channel is the DOM.
    document.documentElement.toggleAttribute("data-ss-notif-private", on && e.notif);
    shield.classList.toggle("on", on);
    shield.setAttribute("aria-pressed", String(on));
    shield.title = !isPro ? "Privacy mode — Status Saver Pro" : on ? "Privacy on — Alt+Z to turn off" : "Privacy off — Alt+Z to turn on";
  }

  // Keep the last N messages clear: mark them, re-marking (once per frame) as WhatsApp adds or swaps rows.
  let clearN = 0;
  let queued = false;
  function markLast() {
    document.querySelectorAll("[data-ss-clear]").forEach((m) => m.removeAttribute("data-ss-clear"));
    if (clearN) [...document.querySelectorAll(MSG)].slice(-clearN).forEach((m) => m.setAttribute("data-ss-clear", ""));
  }
  new MutationObserver(() => {
    if (!clearN || queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; markLast(); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  // Which targets exist right now (self-check, NFR-003). Missing = WhatsApp changed its page, not a user setting.
  function selfCheck() {
    return Object.entries(TARGETS)
      .filter(([, t]) => !t.where || document.querySelector(t.where))
      .map(([k, t]) => ({ key: k, label: t.label, found: t.sel.some((x) => document.querySelector(x)) }));
  }

  // ── UI (own shadow root, like the library) ──
  const host = document.createElement("div");
  host.id = "status-saver-privacy-root";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
      .shield { position: fixed; right: 20px; bottom: 124px; z-index: 2147483000; width: 44px; height: 44px; border: 0; border-radius: 50%;
        background: #fff; color: #54656f; font-size: 20px; box-shadow: 0 6px 20px rgba(0,0,0,.25); cursor: pointer; }
      .shield.on { background: #1daa61; color: #fff; }
      .gear { position: fixed; right: 16px; bottom: 160px; z-index: 2147483000; width: 22px; height: 22px; border: 0; border-radius: 50%;
        background: #111b21; color: #fff; font-size: 12px; cursor: pointer; }
      .panel { position: fixed; right: 76px; bottom: 20px; z-index: 2147483001; width: 300px; max-height: 80vh; overflow: auto; display: none;
        padding: 16px; border-radius: 16px; background: #fff; color: #111b21; box-shadow: 0 20px 50px rgba(0,0,0,.35); font-size: 13px; }
      .panel.open { display: block; }
      h2 { margin: 0 0 10px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0; }
      .sep { border-top: 1px solid #e9edef; margin: 8px 0; }
      .pro { margin-left: 6px; padding: 1px 6px; border-radius: 999px; background: #ffd666; color: #5c3d00; font-size: 10px; font-weight: 700; }
      .pro[hidden] { display: none; }
      input[type=range] { width: 120px; }
      input[type=time], select, input[type=password] { font: inherit; padding: 2px 4px; }
      .check { font-size: 12px; color: #667781; }
      .check b { color: #c0392b; }
      .veil { position: fixed; inset: 0; z-index: 2147483600; display: none; align-items: center; justify-content: center;
        backdrop-filter: blur(28px) saturate(.6); background: rgba(240,242,245,.55); }
      .veil.open { display: flex; }
      .card { width: 280px; padding: 24px; border-radius: 18px; background: #fff; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,.25); }
      .card h3 { margin: 0 0 6px; font-size: 18px; }
      .card p { margin: 0 0 14px; color: #667781; font-size: 13px; }
      .card input { width: 140px; padding: 10px; font-size: 22px; letter-spacing: 10px; text-align: center; border: 2px solid #d1d7db; border-radius: 12px; }
      .card.shake { animation: shake .3s; }
      @keyframes shake { 25% { transform: translateX(-8px) } 75% { transform: translateX(8px) } }
      .err { min-height: 18px; margin-top: 8px; color: #c0392b; font-size: 12px; }
      .btn { border: 0; border-radius: 999px; padding: 6px 12px; background: #1daa61; color: #fff; font-weight: 600; cursor: pointer; }
      .btn.ghost { background: #f0f2f5; color: #111b21; }
    </style>
    <button class="shield" data-testid="ssp-shield" aria-label="Privacy mode" aria-pressed="false">🛡</button>
    <button class="gear" data-testid="ssp-gear" aria-label="Privacy settings">⚙</button>
    <div class="panel" data-testid="ssp-panel" role="dialog" aria-label="Privacy settings">
      <h2>Privacy mode <button class="btn ghost" data-act="close">✕</button></h2>
      <div class="row"><span>Blur WhatsApp Web <small>(Alt+Z)</small><span class="pro" data-pro>PRO</span></span><input type="checkbox" data-k="on" data-pro-ctl data-testid="ssp-on"></div>
      <div class="sep"></div>
      <div data-testid="ssp-els"></div>
      <div class="row"><span>Blur strength<span class="pro" data-pro>PRO</span></span><input type="range" min="2" max="24" data-k="intensity" data-pro-ctl></div>
      <div class="row"><span>Keep last messages clear<span class="pro" data-pro>PRO</span></span>
        <select data-k="lastN" data-pro-ctl><option value="0">None</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></div>
      <div class="sep"></div>
      <div class="row"><span>Hide message text in notifications<span class="pro" data-pro>PRO</span></span><input type="checkbox" data-k="notif" data-pro-ctl></div>
      <div class="row"><span>Schedule<span class="pro" data-pro>PRO</span></span><input type="checkbox" data-k="schedule.on" data-pro-ctl></div>
      <div class="row"><span>From <input type="time" data-k="schedule.from" data-pro-ctl> to <input type="time" data-k="schedule.to" data-pro-ctl></span></div>
      <div class="sep"></div>
      <div class="row"><span>Screen lock PIN <small>(Alt+X)</small><span class="pro" data-pro>PRO</span></span><button class="btn ghost" data-act="pin" data-pro-ctl data-testid="ssp-pin-btn">Set PIN</button></div>
      <div class="row"><span>Auto-lock when idle<span class="pro" data-pro>PRO</span></span>
        <select data-k="autoLockMin" data-pro-ctl><option value="0">Off</option><option value="1">1 min</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option></select></div>
      <div class="row"><span>Panic screen <small>(Ctrl+Shift+P)</small><span class="pro" data-pro>PRO</span></span><button class="btn ghost" data-act="panic" data-pro-ctl>Show</button></div>
      <div class="sep"></div>
      <div class="check" data-testid="ssp-check"></div>
    </div>
    <div class="veil" data-testid="ssp-panic" data-act="panic"></div>
    <div class="veil" data-testid="ssp-lock">
      <form class="card" data-testid="ssp-lock-card">
        <h3>WhatsApp Web is locked</h3>
        <p data-msg>Enter your 4-digit PIN</p>
        <input type="password" inputmode="numeric" maxlength="4" autocomplete="off" data-testid="ssp-pin-input" aria-label="PIN">
        <div class="err" data-err></div>
      </form>
    </div>`;
  const $ = (q) => root.querySelector(q);
  const shield = $(".shield");
  const panel = $(".panel");
  const panic = $("[data-testid=ssp-panic]");
  const lock = $("[data-testid=ssp-lock]");
  const lockCard = $("[data-testid=ssp-lock-card]");
  const pinInput = $("[data-testid=ssp-pin-input]");

  $("[data-testid=ssp-els]").innerHTML = Object.entries(TARGETS).map(([k, t]) =>
    `<div class="row"><span>${t.label}<span class="pro" data-pro>PRO</span></span><input type="checkbox" data-k="els.${k}" data-pro-ctl></div>`).join("");

  const get = (path) => path.split(".").reduce((o, k) => o?.[k], s);
  function renderPanel() {
    root.querySelectorAll("[data-k]").forEach((el) => {
      const v = get(el.dataset.k);
      if (el.type === "checkbox") el.checked = !!v; else el.value = String(v);
    });
    root.querySelectorAll("[data-pro]").forEach((t) => (t.hidden = isPro));
    $("[data-testid=ssp-pin-btn]").textContent = s.pin ? "Remove PIN" : "Set PIN";
    const missing = selfCheck().filter((c) => !c.found);
    $("[data-testid=ssp-check]").innerHTML = missing.length
      ? `Can't find on this page: <b>${missing.map((m) => m.label).join(", ")}</b> — WhatsApp may have changed; those stay unblurred.`
      : "All privacy targets found on this page.";
  }

  root.addEventListener("change", (e) => {
    const el = e.target;
    const k = el.dataset?.k;
    if (!k) return;
    if (el.hasAttribute("data-pro-ctl") && !isPro) { renderPanel(); return proOnly(); }
    const v = el.type === "checkbox" ? el.checked : el.type === "range" || el.tagName === "SELECT" ? Number(el.value) : el.value;
    const [a, b] = k.split(".");
    save(b ? { [a]: { ...s[a], [b]: v } } : { [a]: v });
  });
  root.addEventListener("click", async (e) => {
    const act = e.target?.closest?.("[data-act]")?.dataset.act;
    const proCtl = e.target?.closest?.("[data-pro-ctl]");
    if (proCtl && proCtl.tagName === "BUTTON" && !isPro) return proOnly();
    if (act === "close") panel.classList.remove("open");
    if (act === "panic") panic.classList.toggle("open");
    if (act === "pin") s.pin ? save({ pin: null }) : setPin();
  });
  shield.addEventListener("click", () => (isPro ? save({ on: !s.on }) : proOnly()));
  $(".gear").addEventListener("click", () => { panel.classList.toggle("open"); renderPanel(); });

  // ── PIN lock (FR-013): salted SHA-256 in chrome.storage.local only ──
  const hash = async (pin, salt) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + pin)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  async function setPin() {
    const pin = prompt("Choose a 4-digit PIN for WhatsApp Web:");
    if (pin == null) return;
    if (!/^\d{4}$/.test(pin)) return alert("The PIN must be exactly 4 digits.");
    if (prompt("Type the PIN again:") !== pin) return alert("The PINs didn't match — nothing changed.");
    const salt = crypto.randomUUID();
    await save({ pin: { salt, hash: await hash(pin, salt) } });
  }
  function showLock() {
    if (!s.pin || !isPro) return;
    lock.classList.add("open");
    chrome.storage.local.set({ privacyLocked: true }); // survives a reload
    setTimeout(() => pinInput.focus(), 50);
  }
  pinInput.addEventListener("input", async () => {
    if (pinInput.value.length < 4) return;
    const { privacyCooldownUntil = 0 } = await chrome.storage.local.get("privacyCooldownUntil");
    if (Date.now() < privacyCooldownUntil) { pinInput.value = ""; return; }
    if ((await hash(pinInput.value, s.pin.salt)) === s.pin.hash) {
      tries = 0; pinInput.value = ""; $("[data-err]").textContent = "";
      lock.classList.remove("open");
      lastActive = Date.now();
      return chrome.storage.local.set({ privacyLocked: false });
    }
    tries++;
    pinInput.value = "";
    lockCard.classList.remove("shake"); void lockCard.offsetWidth; lockCard.classList.add("shake");
    if (tries >= MAX_TRIES) {
      tries = 0;
      await chrome.storage.local.set({ privacyCooldownUntil: Date.now() + COOLDOWN_MS });
      $("[data-err]").textContent = "Too many wrong PINs — try again in 30 seconds.";
    } else $("[data-err]").textContent = `Wrong PIN (${MAX_TRIES - tries} left)`;
  });
  lockCard.addEventListener("submit", (e) => e.preventDefault());

  // ── Shortcuts: Alt+Z privacy · Alt+X lock · Ctrl+Shift+P panic (e.code: Alt+letter types a symbol on macOS) ──
  addEventListener("keydown", (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyZ") { e.preventDefault(); isPro ? save({ on: !s.on }) : proOnly(); }
    else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyX") { e.preventDefault(); isPro ? (s.pin ? showLock() : (panel.classList.add("open"), renderPanel())) : proOnly(); }
    else if (e.ctrlKey && e.shiftKey && e.code === "KeyP") { e.preventDefault(); isPro ? panic.classList.toggle("open") : proOnly(); }
  }, true);
  for (const ev of ["mousemove", "keydown", "mousedown", "wheel"]) addEventListener(ev, () => (lastActive = Date.now()), { passive: true, capture: true });

  // Auto-lock + schedule tick.
  setInterval(() => {
    const e = effective();
    if (isPro && s.pin && s.autoLockMin > 0 && !lock.classList.contains("open") && Date.now() - lastActive > s.autoLockMin * 60_000) showLock();
    if (e.schedule.on) apply();
  }, 15_000);

  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "local") return;
    if (c.privacy) load().then(() => { apply(); if (panel.classList.contains("open")) renderPanel(); });
  });

  document.documentElement.append(style, host);
  // Everything is free: hide the leftover PRO badges once, then run.
  root.querySelectorAll("[data-pro]").forEach((t) => (t.hidden = true));
  load().then(async () => {
    apply();
    const { privacyLocked } = await chrome.storage.local.get("privacyLocked");
    if (privacyLocked) showLock();
  });
})();
