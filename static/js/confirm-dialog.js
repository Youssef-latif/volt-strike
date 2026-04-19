(function () {
  function showConfirmDialog(opts) {
    opts = opts || {};
    var message = String(opts.message || "");
    var confirmLabel = String(opts.confirmLabel || "تأكيد");
    var cancelLabel = String(opts.cancelLabel || "إلغاء");
    var danger = !!opts.danger;
    return new Promise(function (resolve) {
      var root = document.createElement("div");
      root.className = "vs-confirm-overlay";
      root.setAttribute("role", "dialog");
      root.setAttribute("aria-modal", "true");
      var panel = document.createElement("div");
      panel.className = "vs-confirm";
      panel.setAttribute("dir", "rtl");
      var msgEl = document.createElement("p");
      msgEl.className = "vs-confirm__message";
      msgEl.id = "vs-confirm-msg-" + String(Date.now());
      msgEl.textContent = message;
      root.setAttribute("aria-labelledby", msgEl.id);
      var actions = document.createElement("div");
      actions.className = "vs-confirm__actions";
      var cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "vs-confirm__btn vs-confirm__btn--ghost";
      cancelBtn.textContent = cancelLabel;
      var okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className =
        "vs-confirm__btn" +
        (danger ? " vs-confirm__btn--danger" : " vs-confirm__btn--primary");
      okBtn.textContent = confirmLabel;
      var settled = false;
      function cleanup(result) {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey);
        root.classList.remove("vs-confirm-overlay--visible");
        setTimeout(function () {
          if (root.parentNode) root.parentNode.removeChild(root);
        }, 220);
        resolve(result);
      }
      function onKey(e) {
        if (e.key === "Escape") {
          e.preventDefault();
          cleanup(false);
        }
      }
      cancelBtn.addEventListener("click", function () {
        cleanup(false);
      });
      okBtn.addEventListener("click", function () {
        cleanup(true);
      });
      root.addEventListener("click", function (e) {
        if (e.target === root) cleanup(false);
      });
      document.addEventListener("keydown", onKey);
      actions.appendChild(okBtn);
      actions.appendChild(cancelBtn);
      panel.appendChild(msgEl);
      panel.appendChild(actions);
      root.appendChild(panel);
      document.body.appendChild(root);
      requestAnimationFrame(function () {
        root.classList.add("vs-confirm-overlay--visible");
        if (danger) {
          cancelBtn.focus();
        } else {
          okBtn.focus();
        }
      });
    });
  }
  window.showConfirmDialog = showConfirmDialog;
})();
