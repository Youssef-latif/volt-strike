(function () {
  function getCookie(name) {
    var v = document.cookie || "";
    var parts = v.split(";").map(function (s) {
      return s.trim();
    });
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(name + "=")) return decodeURIComponent(parts[i].slice(name.length + 1));
    }
    return "";
  }

  function ensureCsrf() {
    return fetch("/api/csrf/", { credentials: "same-origin" }).then(function () {
      return getCookie("csrftoken");
    });
  }

  function apiFetch(url, opts) {
    opts = opts || {};
    opts.credentials = "same-origin";
    opts.headers = opts.headers || {};
    if (!opts.headers["Content-Type"] && opts.body && typeof opts.body === "string") {
      opts.headers["Content-Type"] = "application/json";
    }
    var token = getCookie("csrftoken");
    if (token) opts.headers["X-CSRFToken"] = token;
    return fetch(url, opts);
  }

  var VS_EVENT_LOG = {
    key: "VS_EVENT_LOG_QUEUE",
    push: function (type, message) {
      try {
        var queue = JSON.parse(localStorage.getItem(this.key) || "[]");
        queue.push({ id: "log_" + Date.now() + "_" + Math.floor(Math.random()*1000), type: type, msg: message });
        localStorage.setItem(this.key, JSON.stringify(queue));
      } catch (e) {}
    },
    popAll: function () {
      try {
        var queue = JSON.parse(localStorage.getItem(this.key) || "[]");
        localStorage.setItem(this.key, "[]");
        return queue;
      } catch (e) {
        return [];
      }
    }
  };

  window.VS_API = {
    ensureCsrf: ensureCsrf,
    apiFetch: apiFetch,
    EVENT_LOG: VS_EVENT_LOG,
  };
})();

