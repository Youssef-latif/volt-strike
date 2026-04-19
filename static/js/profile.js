(function () {
  function setMessage(text, isError) {
    var message = document.getElementById("profileMessage");
    if (!message) return;
    message.textContent = text;
    message.classList.toggle("is-error", !!isError);
    message.classList.toggle("is-success", !isError && !!text);
  }
  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }
  function ensureCsrf() {
    return window.VS_API && window.VS_API.ensureCsrf ? window.VS_API.ensureCsrf() : Promise.resolve();
  }
  var currentAvatarBase64 = null;
  function loadProfile() {
    api()("/api/me/")
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data.isAuthenticated) {
          window.location.replace("login.html");
          return;
        }
        var user = data.user || {};
        var nameInput = document.getElementById("profileName");
        var emailInput = document.getElementById("profileEmail");
        var previewImg = document.getElementById("profileAvatarPreview");
        var fallback = document.getElementById("profileAvatarFallback");
        if (nameInput) nameInput.value = user.firstName || user.username || "";
        if (emailInput) emailInput.value = user.email || "";
        if (user.avatarUrl) {
          if (previewImg) {
            previewImg.src = user.avatarUrl;
            previewImg.style.display = "block";
          }
          if (fallback) fallback.style.display = "none";
        } else {
          var initials = (user.firstName || user.username || "?").substring(0, 2).toUpperCase();
          if (fallback) {
            fallback.textContent = initials;
            fallback.style.display = "flex";
          }
          if (previewImg) previewImg.style.display = "none";
        }
      })
      .catch(function (err) {
        console.error("Failed to load profile:", err);
      });
  }
  function handleProfileSubmit(e) {
    e.preventDefault();
    var nameInput = document.getElementById("profileName");
    var emailInput = document.getElementById("profileEmail");
    var passwordInput = document.getElementById("profilePassword");
    var submitBtn = document.getElementById("profileSubmitBtn");
    if (!nameInput || !emailInput) return;
    var payload = {
      firstName: nameInput.value.trim(),
      email: emailInput.value.trim()
    };
    if (passwordInput && passwordInput.value.trim().length >= 6) {
      payload.password = passwordInput.value;
    } else if (passwordInput && passwordInput.value.trim().length > 0) {
      setMessage("Password must be at least 6 characters long.", true);
      return;
    }
    if (currentAvatarBase64) {
      payload.avatarUrl = currentAvatarBase64;
    }
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving...";
    }
    ensureCsrf()
      .then(function () {
        return api()("/api/me/", {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error((data && data.error) || "Failed to update profile");
          }
          return data;
        });
      })
      .then(function (data) {
        setMessage("Profile updated successfully!", false);
        if (passwordInput) passwordInput.value = "";
        if (window.VS_API && typeof window.updateOverview === "function") {
             setTimeout(function() { window.location.reload(); }, 1200);
        } else {
             setTimeout(function() { window.location.reload(); }, 1200);
        }
      })
      .catch(function (err) {
        setMessage(err.message || "An error occurred", true);
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save Changes";
        }
      });
  }
  function handleFormatData() {
    if (!confirm("DANGER: Are you absolutely sure you want to format all your data? This will permanently delete all your tracked devices and meter history.")) {
      return;
    }
    var btn = document.getElementById("formatDataBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Formatting...";
    }
    ensureCsrf()
      .then(function () {
        return api()("/api/me/reset-data/", {
          method: "POST",
        });
      })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error((data && data.error) || "Failed to format data");
          }
          return data;
        });
      })
      .then(function () {
        alert("Your account data has been successfully formatted.");
        window.location.replace("index.html");
      })
      .catch(function (err) {
        alert(err.message || "An error occurred while formatting data");
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Format My Data";
        }
      });
  }
  function attachEvents() {
    var form = document.getElementById("profileForm");
    if (form) {
      form.addEventListener("submit", handleProfileSubmit);
    }
    var photoInput = document.getElementById("profilePhoto");
    if (photoInput) {
      photoInput.addEventListener("change", function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) {
          if (file.size > 2 * 1024 * 1024) {
             alert("Please choose an image smaller than 2MB.");
             return;
          }
          var reader = new FileReader();
          reader.onload = function (e2) {
            currentAvatarBase64 = e2.target.result;
            var img = document.getElementById("profileAvatarPreview");
            var fallback = document.getElementById("profileAvatarFallback");
            if (img) {
              img.src = currentAvatarBase64;
              img.style.display = "block";
            }
            if (fallback) {
              fallback.style.display = "none";
            }
          };
          reader.readAsDataURL(file);
        }
      });
    }
    var formatBtn = document.getElementById("formatDataBtn");
    if (formatBtn) {
      formatBtn.addEventListener("click", handleFormatData);
    }
  }
  ensureCsrf().then(function () {
    loadProfile();
    attachEvents();
  });
})();
