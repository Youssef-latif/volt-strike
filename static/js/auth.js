(function () {
  var GOOGLE_CLIENT_ID = (document.querySelector('meta[name="google-client-id"]') || {}).content || "";

  function setMessage(text, isError) {
    var message = document.getElementById("authMessage");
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

  function redirectToHome() {
    window.setTimeout(function () {
      window.location.href = "index.html";
    }, 900);
  }

  function handleGoogleCredential(response) {
    var credential = response && response.credential ? response.credential : "";
    if (!credential) return;
    ensureCsrf()
      .then(function () {
        return api()("/api/auth/google/", {
          method: "POST",
          body: JSON.stringify({ credential: credential }),
        });
      })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error((data && data.error) || "Google login failed");
          }
          return data;
        });
      })
      .then(function () {
        setMessage("Google login successful. Redirecting...", false);
        redirectToHome();
      })
      .catch(function (err) {
        setMessage(err.message || "Google login failed", true);
      });
  }

  function setupGoogleAuth() {
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      return;
    }

    if (!GOOGLE_CLIENT_ID) {
      setMessage("Google sign-in is not active yet. Add GOOGLE_CLIENT_ID in environment.", true);
      return;
    }

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
      auto_select: true,
      cancel_on_tap_outside: true,
    });

    var renderEl = document.getElementById("googleSignInContainer");
    if (renderEl) {
      window.google.accounts.id.renderButton(renderEl, {
        type: "standard",
        theme: "outline",
        text: "continue_with",
        shape: "pill",
        size: "large",
        width: 280,
      });
    }

    window.google.accounts.id.prompt();
  }

  function handleLocalLogin(event) {
    event.preventDefault();
    var emailInput = document.getElementById("loginEmail");
    var passwordInput = document.getElementById("loginPassword");
    if (!emailInput || !passwordInput || !emailInput.value || !passwordInput.value) {
      setMessage("Please enter email and password.", true);
      return;
    }

    ensureCsrf()
      .then(function () {
        return api()("/api/auth/login/", {
          method: "POST",
          body: JSON.stringify({
            email: emailInput.value.trim(),
            password: passwordInput.value,
          }),
        });
      })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error(data && data.error ? data.error : "Login failed");
          }
          return data;
        });
      })
      .then(function () {
        setMessage("Login successful. Redirecting...", false);
        redirectToHome();
      })
      .catch(function (err) {
        setMessage(err.message || "Login failed", true);
      });
  }

  function handleLocalSignup(event) {
    event.preventDefault();
    var nameInput = document.getElementById("signupName");
    var emailInput = document.getElementById("signupEmail");
    var passwordInput = document.getElementById("signupPassword");
    var photoInput = document.getElementById("signupPhoto");
    
    if (
      !nameInput ||
      !emailInput ||
      !passwordInput ||
      !nameInput.value ||
      !emailInput.value ||
      !passwordInput.value
    ) {
      setMessage("Please complete all fields.", true);
      return;
    }

    var doSignup = function(avatarBase64) {
      ensureCsrf()
        .then(function () {
          return api()("/api/auth/signup/", {
            method: "POST",
            body: JSON.stringify({
              name: nameInput.value.trim(),
              email: emailInput.value.trim(),
              password: passwordInput.value,
              avatar: avatarBase64 || ""
            }),
          });
        })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok || !data.ok) {
              throw new Error(data && data.error ? data.error : "Signup failed");
            }
            return data;
          });
        })
        .then(function () {
          setMessage("Account created successfully. Redirecting...", false);
          redirectToHome();
        })
        .catch(function (err) {
          setMessage(err.message || "Signup failed", true);
        });
    };

    if (photoInput && photoInput.files && photoInput.files[0]) {
      var reader = new FileReader();
      reader.onload = function(e) { doSignup(e.target.result); };
      reader.onerror = function() { doSignup(""); };
      reader.readAsDataURL(photoInput.files[0]);
    } else {
      doSignup("");
    }
  }

  function attachEvents() {
    var loginForm = document.getElementById("loginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", handleLocalLogin);
    }

    var signupForm = document.getElementById("signupForm");
    if (signupForm) {
      signupForm.addEventListener("submit", handleLocalSignup);
    }

    var photoInput = document.getElementById("signupPhoto");
    if (photoInput) {
        photoInput.addEventListener("change", function(e) {
            var file = e.target.files && e.target.files[0];
            if (file) {
                var reader = new FileReader();
                reader.onload = function(e2) {
                    var img = document.getElementById("avatarPreviewImg");
                    var placeholder = document.getElementById("avatarFallback");
                    if (img) {
                        img.src = e2.target.result;
                        img.style.display = "block";
                    }
                    if (placeholder) {
                        placeholder.style.display = "none";
                    }
                };
                reader.readAsDataURL(file);
            }
        });
    }

    var googleButtons = ["googleLoginBtn", "googleSignupBtn"];
    for (var i = 0; i < googleButtons.length; i++) {
      var btn = document.getElementById(googleButtons[i]);
      if (btn) {
        btn.addEventListener("click", function () {
          setupGoogleAuth();
        });
      }
    }
  }

  ensureCsrf().then(function () {
    attachEvents();
    window.addEventListener("load", setupGoogleAuth);
  });
})();
