const WHATSAPP_URL = "https://web.whatsapp.com/";

// Retention: "Until you delete them" (forever, the default) or a local auto-clean window.
// Stored as expiryDays; 0 = keep forever. The library/bridge prune locally — nothing leaves the device.
const expiry = document.getElementById("expiry");
chrome.storage.local.get({ expiryDays: 0 }).then(({ expiryDays }) => {
  expiry.value = Number(expiryDays) > 0 ? String(expiryDays) : "forever";
});
expiry.addEventListener("change", () => {
  const days = expiry.value === "forever" ? 0 : Number(expiry.value);
  chrome.storage.local.set({ expiryDays: days });
});

// Privacy mode master switch — WhatsApp Web tabs follow chrome.storage.local.privacy (CSS-only blur).
const privacyOn = document.getElementById("privacy-on");
chrome.storage.local.get("privacy").then(({ privacy }) => (privacyOn.checked = !!privacy?.on));
privacyOn.addEventListener("change", async () => {
  const { privacy } = await chrome.storage.local.get("privacy");
  chrome.storage.local.set({ privacy: { ...privacy, on: privacyOn.checked } });
});

// Focus an existing WhatsApp Web tab and open the library there; otherwise open WhatsApp Web.
// Host permission on web.whatsapp.com lets tabs.query match by URL without the "tabs" permission.
document.getElementById("open-library").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ url: `${WHATSAPP_URL}*` });
  if (!tab) {
    await chrome.tabs.create({ url: WHATSAPP_URL });
    window.close();
    return;
  }
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "open-library" });
  } catch {
    // Tab was open before the extension was installed — content scripts attach on reload.
    await chrome.tabs.reload(tab.id);
  }
  window.close();
});
