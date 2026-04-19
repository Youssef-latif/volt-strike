(function () {
  function parseHours(value) {
    var text = String(value || "");
    if (text.indexOf("-") > -1) {
      var parts = text.split("-");
      var min = parseFloat(parts[0]);
      var max = parseFloat(parts[1]);
      if (!isNaN(min) && !isNaN(max)) return (min + max) / 2;
    }
    var number = parseFloat(text);
    return isNaN(number) ? 4 : number;
  }
  function updateOverview() {
    var devicesEl = document.getElementById("overview-devices");
    var dailyEl = document.getElementById("overview-daily");
    var monthlyEl = document.getElementById("overview-monthly");
    var noteEl = document.getElementById("overview-note");
    if (!devicesEl || !dailyEl || !monthlyEl || !noteEl) return;
    if (!window.VS_API || !window.VS_API.apiFetch) return;
    window.VS_API.apiFetch('/api/devices/')
      .then(function(res) { return res.json(); })
      .then(function(data) {
         var devices = data.devices || [];
         var totalDailyKwh = 0;
         var missingWattCount = 0;
         for (var i = 0; i < devices.length; i++) {
           var item = devices[i] || {};
           var count = Number(item.count || 1);
           var hours = parseFloat(item.hoursPerDay) || 4.0;
           var watt = Number(item.watt);
           if (isNaN(count) || count < 1) count = 1;
           if (isNaN(watt) || watt <= 0) {
             missingWattCount++;
             continue;
           }
           totalDailyKwh += (watt * count * hours) / 1000;
         }
         var monthlyKwh = totalDailyKwh * 30;
         devicesEl.textContent = String(devices.length);
         dailyEl.textContent = totalDailyKwh.toFixed(2);
         monthlyEl.textContent = monthlyKwh.toFixed(2);
         if (devices.length === 0) {
           noteEl.textContent = "Add your devices to view your usage forecast.";
         } else if (missingWattCount > 0) {
           noteEl.textContent = "Some devices have no watt value, so they are not included.";
         } else {
           noteEl.textContent = "Calculated from your saved watt values and operating hours.";
         }
      })
      .catch(function(err) {});
  }
  function checkAuthAndRender() {
    if (!window.VS_API || !window.VS_API.apiFetch) return;
    window.VS_API.apiFetch('/api/me/')
      .then(function(res) { return res.json(); })
      .then(function(data) {
        var isAuth = data.isAuthenticated;
        var path = window.location.pathname.split('/').pop() || "";
        var securePages = ['devices.html', 'add-device.html', 'usage-overview.html', 'electricity-meter.html', 'profile.html'];
        if (!isAuth && securePages.indexOf(path) !== -1) {
           window.location.replace("login.html");
           return;
        }
        var accountBtn = document.evaluate("//button[contains(text(), 'Account')]", document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
        if (isAuth && accountBtn) {
           var user = data.user || {};
           var avatarUrl = user.avatarUrl;
           var initials = (user.firstName || user.username || "?").substring(0,2).toUpperCase();
           accountBtn.innerHTML = avatarUrl
              ? '<img src="' + avatarUrl + '" style="width:32px; height:32px; border-radius:50%; object-fit:cover; vertical-align:middle; display:inline-block; margin-top:-4px;" alt="User"> <span class="chev" aria-hidden="true">▾</span>'
              : '<div style="width:32px; height:32px; border-radius:50%; background:#4CAF50; color:#fff; display:inline-flex; align-items:center; justify-content:center; vertical-align:middle; margin-top:-4px; font-weight:bold; font-size:14px;">' + initials + '</div> <span class="chev" aria-hidden="true">▾</span>';
           var menu = accountBtn.nextElementSibling;
           if (menu && menu.classList.contains('dropdown-menu')) {
               menu.innerHTML =
                   '<div style="padding: 12px 16px; color: #fff; font-size: 14px; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 4px;">' +
                   '<b>' + (user.firstName || user.username) + '</b><br><span style="font-size:12px;opacity:0.8">' + user.email + '</span></div>' +
                   '<a href="profile.html" role="menuitem"><i class="fa-solid fa-user"></i> Profile Settings</a>' +
                   '<a href="#" id="logoutBtn" role="menuitem"><i class="fa-solid fa-arrow-right-from-bracket"></i> Logout</a>';
               var logoutBtn = document.getElementById("logoutBtn");
               if (logoutBtn) {
                   logoutBtn.addEventListener("click", function(e) {
                       e.preventDefault();
                       window.VS_API.apiFetch('/api/auth/logout/', { method: "POST" })
                         .then(function() { window.location.href = "login.html"; });
                   });
               }
           }
           var footerLinks = document.querySelector('.footer-links');
           if (footerLinks) {
              var loginLink = footerLinks.querySelector('a[href="login.html"]');
              var signupLink = footerLinks.querySelector('a[href="signup.html"]');
              if (loginLink && loginLink.parentElement) loginLink.parentElement.remove();
              if (signupLink && signupLink.parentElement) signupLink.parentElement.remove();

              var avatarImgOrInitials = avatarUrl
                 ? '<img src="' + avatarUrl + '" style="width:24px; height:24px; border-radius:50%; object-fit:cover; flex-shrink:0;" alt="User">'
                 : '<div style="width:24px; height:24px; border-radius:50%; background:var(--vs-accent); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:11px; flex-shrink:0;">' + initials + '</div>';

              var profileLi = document.createElement('li');
              profileLi.innerHTML = '<a href="profile.html" style="display:flex; align-items:center; gap:8px;">' + avatarImgOrInitials + '<span>' + (user.firstName || user.username || 'Profile') + '</span></a>';
              footerLinks.appendChild(profileLi);

              var logoutLi = document.createElement('li');
              logoutLi.innerHTML = '<a href="#" id="footerLogoutBtn" style="display:flex; align-items:center; gap:6px;"><i class="fa-solid fa-arrow-right-from-bracket"></i> <span>Logout</span></a>';
              footerLinks.appendChild(logoutLi);

              var footerLogoutBtn = document.getElementById('footerLogoutBtn');
              if (footerLogoutBtn) {
                  footerLogoutBtn.addEventListener('click', function(e) {
                      e.preventDefault();
                      window.VS_API.apiFetch('/api/auth/logout/', { method: "POST" })
                         .then(function() { window.location.href = "login.html"; });
                  });
              }
           }
        }
      })
      .catch(function(err) {});
  }
  var y = document.getElementById("y");
  if (y) {
    y.textContent = String(new Date().getFullYear());
  }
  updateOverview();
  if (window.VS_API && window.VS_API.ensureCsrf) {
      window.VS_API.ensureCsrf().then(checkAuthAndRender);
  } else {
      window.addEventListener('load', function() {
         if (window.VS_API && window.VS_API.ensureCsrf) window.VS_API.ensureCsrf().then(checkAuthAndRender);
      });
  }
})();
