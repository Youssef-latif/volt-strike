(function () {
  var DEFAULT_MS = 4200;
  var container = null;

  function ensureContainer() {
    if (container) return container;
    container = document.createElement("div");
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-relevant", "additions text");
    document.body.appendChild(container);
    return container;
  }

  function showToast(message, opts) {
    opts = opts || {};
    var type = opts.type === "error" ? "error" : "success";
    var duration =
      typeof opts.duration === "number" && opts.duration >= 0
        ? opts.duration
        : DEFAULT_MS;

    var c = ensureContainer();
    var el = document.createElement("div");
    el.className = "toast toast--" + type;
    el.setAttribute("role", type === "error" ? "alert" : "status");

    var icon = document.createElement("span");
    icon.className = "toast__icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = type === "error" ? "!" : "✓";

    var text = document.createElement("span");
    text.className = "toast__text";
    text.textContent = String(message || "");

    el.appendChild(icon);
    el.appendChild(text);
    c.appendChild(el);

    requestAnimationFrame(function () {
      el.classList.add("toast--visible");
    });

    var hideTimer = null;
    function dismiss() {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = null;
      el.classList.remove("toast--visible");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 280);
    }

    hideTimer = setTimeout(dismiss, duration);
  }

  window.showToast = showToast;
})();
