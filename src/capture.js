// auto-capture (FR-001/FR-002): every photo/video status the user views is copied into the local library.
// Runs in the page MAIN world on purpose: WhatsApp's service worker serves the decrypted /stream/ video
// only to the page — the same fetch from an isolated content script returns 404 (verified 2026-11-15).
(() => {
  // The rail button is localized; fall back to its position (Chats · Calls · Status · …).
  // ponytail: label list + position heuristic — add locales as users report misses.
  const STATUS_LABELS = ["Status", "Estado", "Estados", "Atualizações", "Statut", "स्टेटस", "Pembaruan", "Updates"];
  const STATUS_RAIL_INDEX = 2;
  const MIN_AREA = 40000; // skips list thumbnails and avatars
  const inFlight = new Set();

  function statusSectionActive() {
    const rail = [...document.querySelectorAll("button[aria-pressed]")].filter(
      (b) => b.getBoundingClientRect().x < 80,
    );
    const button = rail.find((b) => STATUS_LABELS.includes(b.getAttribute("aria-label"))) ?? rail[STATUS_RAIL_INDEX];
    return button?.getAttribute("aria-pressed") === "true";
  }

  function mediaOnScreen() {
    const large = [...document.querySelectorAll("img, video")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width * r.height > MIN_AREA;
    });
    const video = large.find((el) => el.tagName === "VIDEO" && el.currentSrc.includes("/stream/"));
    if (video) return { kind: "video", src: video.currentSrc };
    // The viewer first shows a blurred data: preview, then swaps in the full-res blob: image.
    const image = large.find((el) => el.tagName === "IMG" && el.currentSrc.startsWith("blob:"));
    return image ? { kind: "image", src: image.currentSrc } : null;
  }

  const sent = new Set(); // srcs already handed to the library this page session

  // Fetches the media and posts it to the ISOLATED world, which owns storage + dedupe.
  // `download: true` asks the library to also save it to disk (quick-save chip).
  async function capture({ kind, src }, download = false) {
    if ((sent.has(src) && !download) || inFlight.has(src)) return;
    inFlight.add(src);
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
      const id = Array.from(digest.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
      window.postMessage(
        { source: "status-saver", type: "capture", id, kind, mime: blob.type, blob, download },
        location.origin,
      );
      sent.add(src);
    } catch (err) {
      console.debug("[status-saver] capture failed", err); // retried on the next tick
    } finally {
      inFlight.delete(src);
    }
  }

  function currentStatusMedia() {
    return statusSectionActive() ? mediaOnScreen() : null;
  }

  // Quick-save chip in the UI (ISOLATED world) → capture the on-screen status and download it.
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.data?.source !== "status-saver-ui" || e.data.type !== "save-current") return;
    const media = currentStatusMedia();
    if (media) capture(media, true);
  });

  // ponytail: 1 s poll instead of a MutationObserver — WhatsApp re-renders constantly and the
  // poll is two cheap querySelectorAll calls; switch to an observer if it ever shows in profiles.
  let viewerActive = false;
  setInterval(() => {
    const media = currentStatusMedia();
    if (!!media !== viewerActive) {
      viewerActive = !!media;
      window.postMessage({ source: "status-saver", type: "viewer", active: viewerActive }, location.origin);
    }
    if (media) capture(media);
  }, 1000);
})();
