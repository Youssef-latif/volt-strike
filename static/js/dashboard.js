(function () {
  var usersEl = document.getElementById("dashUsers");
  var devicesEl = document.getElementById("dashDevices");
  var usersWithDevicesEl = document.getElementById("dashUsersWithDevices");
  var avgEl = document.getElementById("dashAvg");
  var tableWrap = document.getElementById("dashTableWrap");
  if (!usersEl || !devicesEl || !usersWithDevicesEl || !avgEl || !tableWrap) return;

  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }

  api()("/api/dashboard/stats/")
    .then(function (r) {
      if (!r.ok) throw new Error("Forbidden");
      return r.json();
    })
    .then(function (data) {
      usersEl.textContent = data.totalUsers;
      devicesEl.textContent = data.totalDevices;
      usersWithDevicesEl.textContent = data.usersWithDevices;
      avgEl.textContent = data.avgDevicesPerUser;
      var rows = (data.users || [])
        .map(function (u) {
          return (
            "<tr><td>" +
            (u.username || "") +
            "</td><td>" +
            (u.email || "") +
            "</td><td>" +
            (u.device_count || 0) +
            "</td></tr>"
          );
        })
        .join("");
      tableWrap.innerHTML =
        '<table class="table"><thead><tr><th>User</th><th>Email</th><th>Devices</th></tr></thead><tbody>' +
        rows +
        "</tbody></table>";
    })
    .catch(function () {
      tableWrap.textContent = "Dashboard is available for admin users only.";
    });
})();
