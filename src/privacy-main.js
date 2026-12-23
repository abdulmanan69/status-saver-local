// privacy-mode notification privacy (FR-014). MAIN world at document_start, so WhatsApp Web's own code gets the
// wrapped Notification. While privacy.js marks <html data-ss-notif-private>, notifications keep the sender (title)
// but never show message text. Nothing is read or sent — the body is just replaced.
(() => {
  const PRIVATE_BODY = "New message";
  const isPrivate = () => document.documentElement.hasAttribute("data-ss-notif-private");
  const scrub = (opts) => (isPrivate() && opts && "body" in opts ? { ...opts, body: PRIVATE_BODY } : opts);

  const Native = window.Notification;
  if (Native) {
    const Wrapped = function Notification(title, opts) { return new Native(title, scrub(opts)); };
    Wrapped.prototype = Native.prototype;
    Object.setPrototypeOf(Wrapped, Native); // keeps permission / requestPermission / maxActions
    window.Notification = Wrapped;
  }
  const show = window.ServiceWorkerRegistration?.prototype.showNotification;
  if (show) {
    ServiceWorkerRegistration.prototype.showNotification = function (title, opts) { return show.call(this, title, scrub(opts)); };
  }
})();
