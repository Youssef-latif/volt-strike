(function () {
  var notifList = document.getElementById("heroNotifList");
  var clearAllBtn = document.getElementById("heroNotifClearAll");
  if (!notifList || !clearAllBtn) return;
  var activeNotifications = [];
  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }
  renderNotifs();
  function generateInsights(devices) {
      const insights = [];
      devices.forEach(d => {
          let watt = Number(d.watt) || 0;
          let hours = Number(d.hours) || 0;
          if (d.isOn !== false) {
              if (hours >= 8 && watt >= 800) {
                  insights.push({
                      id: 'danger_' + d.id,
                      type: 'danger',
                      msg: `<strong>${d.name}</strong> يعمل باستمرار وقدرته عالية جداً (${watt} واط). هذا يهدد شريحتك الحالية!`,
                      device: d,
                      actionLabel: 'إيقاف فوراً'
                  });
              }
              else if (hours >= 4 && watt >= 300) {
                  insights.push({
                      id: 'warn_' + d.id,
                      type: 'warning',
                      msg: `انتبه: <strong>${d.name}</strong> يعمل الآن ويستهلك (${watt} واط).`,
                      device: d,
                      actionLabel: 'إيقاف الجهاز'
                  });
              }
          } else {
              if (watt >= 300) {
                  insights.push({
                      id: 'success_' + d.id,
                      type: 'success',
                      msg: `عمل رائع! تم رصد إيقاف <strong>${d.name}</strong> وهذا سيوفر لك الكثير!`,
                      device: d,
                      actionLabel: null
                  });
              } else {
                  insights.push({
                      id: 'info_' + d.id,
                      type: 'info',
                      msg: `الجهاز <strong>${d.name}</strong> مفصول حالياً. استمر في ترشيد الاستهلاك.`,
                      device: d,
                      actionLabel: null
                  });
              }
          }
      });
      return insights;
  }
  function renderNotifs() {
      notifList.innerHTML = "";
      if (activeNotifications.length === 0) {
          notifList.innerHTML = '<div class="ai-notif-card ai-notif-card--success" style="animation:none;"><p class="ai-notif-card__msg" style="margin:0;"><i class="fa-solid fa-seedling"></i> وضع الاستهلاك آمن ومستقر حالياً. نقوم بمراقبة أجهزتك.</p></div>';
          return;
      }
      activeNotifications.forEach((notif, index) => {
          var card = document.createElement("div");
          card.className = "ai-notif-card ai-notif-card--" + notif.type;
          var msgEl = document.createElement("p");
          msgEl.className = "ai-notif-card__msg";
          msgEl.innerHTML = notif.msg;
          var closeBtn = document.createElement("button");
          closeBtn.className = "ai-notif-card__close";
          closeBtn.innerHTML = '<i class="fa-solid fa-times"></i>';
          closeBtn.onclick = () => {
              var removed = activeNotifications.splice(index, 1)[0];
              if (removed && removed.isLog) {
                  removeLogFromStorage(removed.id);
              }
              renderNotifs();
          };
          card.appendChild(closeBtn);
          card.appendChild(msgEl);
          if (notif.actionLabel) {
              var actBtn = document.createElement("button");
              actBtn.className = "ai-notif-action-btn " + (notif.type === 'danger' ? 'ai-notif-action-btn--danger' : '');
              actBtn.textContent = notif.actionLabel;
              actBtn.onclick = () => {
                  toggleDeviceOff(notif.device.id, notif.id);
              };
              card.appendChild(actBtn);
          }
          notifList.appendChild(card);
          setTimeout(() => {
              var idx = activeNotifications.findIndex(n => n.id === notif.id);
              if (idx > -1) {
                  activeNotifications.splice(idx, 1);
                  renderNotifs();
              }
          }, 120000);
      });
  }
  function toggleDeviceOff(deviceId, notifId) {
      if(!window.VS_API) return;
      window.VS_API.ensureCsrf().then(function() {
          return api()("/api/devices/" + deviceId + "/", {
              method: "PATCH",
              body: JSON.stringify({ isOn: false })
          });
      })
      .then(function() {
          var idx = activeNotifications.findIndex(n => n.id === notifId);
          if (idx > -1) {
              activeNotifications.splice(idx, 1);
          }
          load();
      })
      .catch(console.error);
  }
  function load() {
    api()("/api/devices/")
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        return r.json();
      })
      .then(function (data) {
        var items = Array.isArray(data) ? data : (data.items || []);
        var newInsights = generateInsights(items);
        newInsights.forEach(ni => {
           if(!activeNotifications.find(an => an.id === ni.id)) {
               activeNotifications.push(ni);
           }
        });
        activeNotifications = activeNotifications.filter(an => an.isLog || newInsights.find(ni => ni.id === an.id));
        renderNotifs();
      })
      .catch(console.error);
  }
  function processEventLogs() {
      var logs = [];
      try {
          var raw = localStorage.getItem("VS_EVENT_LOG_QUEUE");
          if (raw) logs = JSON.parse(raw);
          if (!Array.isArray(logs)) logs = [];
          if (logs.length > 0) {
              var now = Date.now();
              var keptLogs = [];
              logs.forEach(log => {
                  try {
                      if (!log.posted && window.VS_API && window.VS_API.ensureCsrf) {
                          window.VS_API.ensureCsrf().then(function() {
                              api()("/api/notifications/log/", {
                                  method: "POST",
                                  body: JSON.stringify({ type: log.type, message: log.msg })
                              });
                          }).catch(function(){});
                          log.posted = true;
                      }
                  } catch(e) {}
                  var ageStr = log.id.replace("log_", "").split("_")[0];
                  var age = Number(ageStr) || 0;
                  if (now - age < 43200000) {
                      keptLogs.push(log);
                      activeNotifications.push({
                          id: log.id,
                          type: log.type || "info",
                          msg: log.msg || "",
                          actionLabel: null,
                          isLog: true,
                          expireAt: age + 43200000
                      });
                  }
              });
              localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(keptLogs));
          }
      } catch(e) {
          localStorage.setItem("VS_EVENT_LOG_QUEUE", "[]");
      }
  }
  function removeLogFromStorage(id) {
      try {
          var raw = localStorage.getItem("VS_EVENT_LOG_QUEUE");
          if (raw) {
              var logs = JSON.parse(raw);
              logs = logs.filter(l => l.id !== id);
              localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(logs));
          }
      } catch(e) {}
  }
  clearAllBtn.addEventListener("click", function() {
      activeNotifications = [];
      localStorage.setItem("VS_EVENT_LOG_QUEUE", "[]");
      renderNotifs();
  });
  processEventLogs();
  renderNotifs();
  (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve()).then(function () {
    load();
    setInterval(load, 30000);
  });
})();
