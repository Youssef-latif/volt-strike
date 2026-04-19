(function () {
  var cardsEl = document.getElementById("devicesCards");
  var addNewBtn = document.getElementById("addNewDeviceBtn");
  var clearBtn = document.getElementById("clearDevicesBtn");
  var powerOnAllBtn = document.getElementById("powerOnAllBtn");
  var powerOffAllBtn = document.getElementById("powerOffAllBtn");

  if (!cardsEl) return;

  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }

  function ensureCsrf() {
    return window.VS_API && window.VS_API.ensureCsrf ? window.VS_API.ensureCsrf() : Promise.resolve();
  }

  function pushEventLog(type, msg) {
      try {
          var q = JSON.parse(localStorage.getItem("VS_EVENT_LOG_QUEUE") || "[]");
          q.push({ id: "log_" + Date.now() + "_" + Math.floor(Math.random()*1000), type: type, msg: msg });
          localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(q));
      } catch(e) {}
  }

  function buildMeterCard(meter) {
    var card = document.createElement("article");
    var imageSrc =
      meter.photo ||
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='380'%3E%3Crect width='100%25' height='100%25' fill='%230a1a18'/%3E%3Ctext x='50%25' y='50%25' fill='%23408a71' font-family='Arial' font-size='24' text-anchor='middle' dominant-baseline='middle'%3E%E2%9A%A1%3C/text%3E%3C/svg%3E";
    card.className = "device-card device-card--meter";
    card.innerHTML =
      '<img class="device-card__photo" src="' +
      imageSrc +
      '" alt="صورة العداد">' +
      '<div class="device-card__body">' +
      '<p class="device-card__meter-label">عداد الكهرباء</p>' +
      '<h3 class="device-card__name"></h3>' +
      '<p class="device-card__status device-card__status--meter"><i class="fa-solid fa-gauge-high"></i><span>مسجّل</span></p>' +
      '<div class="device-card__actions">' +
      '<a class="device-card__btn device-card__btn--meter-edit" href="electricity-meter.html">' +
      '<i class="fa-solid fa-pen"></i> تعديل العداد</a>' +
      "</div>" +
      "</div>";
    card.querySelector(".device-card__name").textContent = meter.name || "العداد";
    return card;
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

  function fetchMeter() {
    return api()("/api/meter/")
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        return r.json();
      })
      .then(function (data) {
        return data && data.item ? data.item : null;
      })
      .catch(function () {
        return null;
      });
  }

  function render() {
    return Promise.all([fetchDevices(), fetchMeter()]).then(function (res) {
      var devices = res[0] || [];
      var meter = res[1];

      cardsEl.innerHTML = "";
      var hasMeter = !!meter;
      var hasDevices = devices.length > 0;

      if (hasMeter) cardsEl.appendChild(buildMeterCard(meter));

      if (!hasDevices) {
        if (!hasMeter) {
          cardsEl.innerHTML = '<p class="devices-empty">لا يوجد أجهزة حالياً. أضف جهازك الأول.</p>';
        } else {
          var hint = document.createElement("p");
          hint.className = "devices-empty devices-empty--with-meter";
          hint.textContent = "لا يوجد أجهزة بعد. أضف جهازك الأول.";
          cardsEl.appendChild(hint);
        }
        return;
      }

      devices.forEach(function (device) {
        var card = document.createElement("article");
        var imageSrc =
          device.image ||
          "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='380'%3E%3Crect width='100%25' height='100%25' fill='%230a1a18'/%3E%3Ctext x='50%25' y='50%25' fill='%23d0d8d5' font-family='Arial' font-size='28' text-anchor='middle' dominant-baseline='middle'%3ENo Device Image%3C/text%3E%3C/svg%3E";
        var isOn = device.isOn !== false;
        card.className = "device-card";
        card.innerHTML =
          '<img class="device-card__photo" src="' +
          imageSrc +
          '" alt="Device image">' +
          '<div class="device-card__body">' +
          '<h3 class="device-card__name"></h3>' +
          '<p class="device-card__status"><i class="fa-solid fa-circle"></i><span>' +
          (isOn ? "On" : "Off") +
          "</span></p>" +
          '<div class="device-card__actions">' +
          '<button type="button" class="device-card__btn device-card__btn--power" data-action="duplicate" data-id="' +
          device.id +
          '"><i class="fa-solid fa-plus"></i> نفس الجهاز</button>' +
          '<button type="button" class="device-card__btn device-card__btn--remove" data-action="remove" data-id="' +
          device.id +
          '"><i class="fa-solid fa-trash"></i> حذف</button>' +
          '<button type="button" class="device-card__btn device-card__btn--power ' +
          (isOn ? "" : "is-off") +
          '" data-action="toggle" data-id="' +
          device.id +
          '"><i class="fa-solid fa-power-off"></i> ' +
          (isOn ? "إيقاف" : "تشغيل") +
          "</button>" +
          "</div>" +
          "</div>";
        card.querySelector(".device-card__name").textContent = device.name || "جهاز";
        cardsEl.appendChild(card);
      });
    });
  }

  cardsEl.addEventListener("click", function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var actionBtn = target.closest("[data-action]");
    if (!actionBtn) return;

    var action = actionBtn.getAttribute("data-action");
    var id = Number(actionBtn.getAttribute("data-id"));
    if (isNaN(id)) return;

    if (action === "remove") {
      ensureCsrf()
        .then(function () {
          return api()("/api/devices/" + id + "/", { method: "DELETE" });
        })
        .then(function () {
          var name = actionBtn.closest(".device-card") ? actionBtn.closest(".device-card").querySelector(".device-card__name").textContent : "جهاز";
          pushEventLog("warning", "تم مسح الجهاز نهائياً: " + name);
          render();
        });
      return;
    }

    if (action === "duplicate") {
      ensureCsrf()
        .then(function () {
          return api()("/api/devices/" + id + "/duplicate/", { method: "POST" });
        })
        .then(function () {
          var name = actionBtn.closest(".device-card") ? actionBtn.closest(".device-card").querySelector(".device-card__name").textContent : "جهاز";
          pushEventLog("info", "تمت إضافة نسخة جديدة من: " + name);
          render();
          showToast("تمت إضافة نسخة جديدة من الجهاز", { type: "success" });
        });
      return;
    }

    if (action === "toggle") {
      var willTurnOn = actionBtn.classList.contains("is-off");
      ensureCsrf()
        .then(function () {
          return api()("/api/devices/" + id + "/", {
            method: "PATCH",
            body: JSON.stringify({ isOn: willTurnOn }),
          });
        })
        .then(function () {
          var name = actionBtn.closest(".device-card") ? actionBtn.closest(".device-card").querySelector(".device-card__name").textContent : "جهاز";
          pushEventLog(willTurnOn ? "success" : "danger", (willTurnOn ? "تم تشغيل " : "تم إيقاف ") + name);
          render();
        });
    }
  });

  if (addNewBtn) {
    addNewBtn.addEventListener("click", function () {
      window.location.href = "add-device.html";
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      showConfirmDialog({
        message: "حذف كل الأجهزة؟",
        confirmLabel: "حذف الكل",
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
            pushEventLog("danger", "انتباه: تم مسح جميع الأجهزة من حسابك!");
            render();
            showToast("تم حذف جميع الأجهزة", { type: "success" });
          });
      });
    });
  }

  function switchAllDevices(isOn) {
    ensureCsrf()
      .then(function () {
        return fetchDevices();
      })
      .then(function (devices) {
        if (!devices.length) return;
        var updates = devices.map(function (d) {
          return api()("/api/devices/" + d.id + "/", {
            method: "PATCH",
            body: JSON.stringify({ isOn: isOn }),
          });
        });
        return Promise.all(updates);
      })
      .then(function () {
        pushEventLog(isOn ? "info" : "warning", isOn ? "تم تشغيل جميع أجهزتك دفعة واحدة." : "تم فصل التيار عن جميع الأجهزة.");
        render();
      });
  }

  if (powerOnAllBtn) {
    powerOnAllBtn.addEventListener("click", function () {
      switchAllDevices(true);
    });
  }
  if (powerOffAllBtn) {
    powerOffAllBtn.addEventListener("click", function () {
      switchAllDevices(false);
    });
  }

  ensureCsrf().then(function () {
    render();
  });
})();
