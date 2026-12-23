# Status Saver Local — WhatsApp Web Blur & Backup (Offline)

A fully offline Chrome extension (Manifest V3) for WhatsApp Web. Save viewed statuses,
blur chats on screen with a PIN lock, and back up a chat to a file — **everything stays
on your computer**.

This is a modified fork of a "Status Saver for WhatsApp Web" extension, with **all
paywall and network code removed**. Every feature is free, and the extension makes
**no network requests of any kind** — no account, no servers, no tracking, not even an
IP lookup.

## Features (all free)

- **Auto-save statuses** — every photo/video status you view on WhatsApp Web is copied
  into a local library (IndexedDB), with preview, download, and "Save all" / zip export.
- **Privacy blur** — CSS-only on-screen blur of names, photos, previews, messages, media
  and the typing box. Hover to reveal, adjustable strength, keep the last N messages clear.
- **PIN lock** — salted SHA-256 screen lock with auto-lock-when-idle and a panic overlay.
- **Schedule** — turn blur on automatically during a daily window.
- **Notification privacy** — replace message text in WhatsApp Web notifications.
- **Chat backup** — export the open chat to HTML, CSV, Excel (.xlsx) or JSON, optionally
  with photos/videos bundled in a zip. Reads the chat only when you start an export.

## Privacy

- No network requests. The only `fetch()` calls read WhatsApp's own in-page `blob:` media
  so it can be saved locally.
- Permissions: `storage` and host access to `https://web.whatsapp.com/*` only. No `tabs`,
  no `<all_urls>`, no `webRequest`, no auto-update server.
- All data lives in the extension's own-origin IndexedDB and `chrome.storage.local`.
- Statuses are kept until you delete them (default). You can optionally pick a local
  auto-clean window (1 / 3 / 7 days) in the popup.

> The PIN lock is on-screen blur only — it hides content from a shoulder-surfer. It is
> not encryption and does not stop someone with access to your Chrome profile.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select this folder.

## Not affiliated

Not affiliated with, endorsed by, or connected to WhatsApp or Meta.
