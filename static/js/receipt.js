(function () {
  var container = document.getElementById("items-container");
  if (!container) return;

  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }

  function ensureCsrf() {
    return window.VS_API && window.VS_API.ensureCsrf ? window.VS_API.ensureCsrf() : Promise.resolve();
  }

  function fetchDevices() {
    return api()("/api/devices/")
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        return r.json();
      })
      .then(function (data) {
        return (data && data.items) || [];
      })
      .catch(function () {
        return [];
      });
  }

  function render() {
    fetchDevices().then(function (devices) {
      container.innerHTML = "";

      if (devices.length === 0) {
        container.innerHTML = '<p class="receipt-empty">مفيش أجهزة</p>';
        return;
      }

      devices.forEach(function (device, index) {
        var item = document.createElement("div");
        item.className = "item";
        item.innerHTML =
          '<span class="item-name"></span>' +
          '<div class="controls">' +
          '<button type="button" class="minus" data-index="' +
          index +
          '">−</button>' +
          '<span class="count">' +
          device.count +
          "</span>" +
          '<button type="button" class="plus" data-index="' +
          index +
          '">+</button>' +
          "</div>" +
          '<button type="button" class="delete" data-index="' +
          index +
          '" aria-label="حذف">🗑️</button>';
        item.querySelector(".item-name").textContent = device.name;
        container.appendChild(item);
      });
    });
  }

  var clearReceiptBtn = document.getElementById("clearReceiptBtn");
  if (clearReceiptBtn) {
    clearReceiptBtn.addEventListener("click", function () {
      showConfirmDialog({
        message: "مسح القائمة بالكامل؟",
        confirmLabel: "مسح",
        cancelLabel: "إلغاء",
        danger: true,
      }).then(function (ok) {
        if (!ok) return;
        ensureCsrf()
          .then(function () {
            return fetchDevices();
          })
          .then(function (devices) {
            var deletes = devices.map(function (d) {
              return api()("/api/devices/" + d.id + "/", { method: "DELETE" });
            });
            return Promise.all(deletes);
          })
          .then(function () {
            render();
            showToast("تم مسح القائمة", { type: "success" });
          });
      });
    });
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    t = t.closest("[data-index]");
    if (!t || !t.dataset) return;
    var indexStr = t.dataset.index;
    if (indexStr === undefined) return;

    var index = parseInt(indexStr, 10);
    if (isNaN(index)) return;

    fetchDevices().then(function (devices) {
      if (!devices[index]) return;
      var d = devices[index];

      var patch = null;
      if (t.classList.contains("plus")) {
        patch = { count: (d.count || 1) + 1 };
      } else if (t.classList.contains("minus")) {
        patch = { count: Math.max(1, (d.count || 1) - 1) };
      }

      if (t.classList.contains("delete")) {
        ensureCsrf()
          .then(function () {
            return api()("/api/devices/" + d.id + "/", { method: "DELETE" });
          })
          .then(function () {
            render();
          });
        return;
      }

      if (!patch) return;
      ensureCsrf()
        .then(function () {
          return api()("/api/devices/" + d.id + "/", {
            method: "PATCH",
            body: JSON.stringify(patch),
          });
        })
        .then(function () {
          render();
        });
    });
  });

  ensureCsrf().then(function () {
    render();
  });
})();
