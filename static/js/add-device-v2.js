(function () {
  var formEl = document.getElementById("deviceForm");
  var fileEl = document.getElementById("file-upload");
  var nameEl = document.getElementById("deviceName");
  var wattEl = document.getElementById("deviceWatt");
  var hoursEl = document.getElementById("deviceHours");
  var uploadBtnEl = document.getElementById("uploadBtn");
  var analyzeBtnEl = document.getElementById("analyzeBtn");
  var resultEl = document.getElementById("analysisResult");
  if (!formEl || !fileEl || !nameEl) return;
  var pendingImage = "";
  var selectedFile = null;
  function setUploadLabelSelected() {
    if (uploadBtnEl) {
      uploadBtnEl.innerHTML = '<i class="fa-solid fa-check"></i><span>تم رفع الصورة</span>';
    }
  }
  function resetUploadLabel() {
    if (uploadBtnEl) {
      uploadBtnEl.innerHTML =
        '<i class="fa-regular fa-image" aria-hidden="true"></i><span>ارفع صورة الجهاز</span>';
    }
  }
  function renderAnalysisResult(data) {
    if (!resultEl) return;
    var userDeviceName = nameEl ? String(nameEl.value || "").trim() : "";
    var shownName = userDeviceName || String(data.device_name || "-");
    resultEl.innerHTML =
      '<div class="analysis-result-card">' +
      "<h3>نتيجة التحليل</h3>" +
      "<p><strong>اسم الجهاز:</strong> " + shownName + "</p>" +
      "<p><strong>القدرة:</strong> " + String(data.watt || 0) + " وات</p>" +
      "<p><strong>الاستهلاك الشهري:</strong> " + String(data.monthly_kwh || 0) + " كيلووات/ساعة</p>" +
      "<p><strong>التكلفة التقديرية:</strong> " + String(data.estimated_cost || 0) + "</p>" +
      "</div>";
  }
  function autoFillFormFromAnalysis(data) {
    var deviceName = String((data && data.device_name) || "").trim();
    var watt = Number(data && data.watt);
    var dailyKwh = Number(data && data.daily_kwh);
    if (nameEl && deviceName && !String(nameEl.value || "").trim()) {
      nameEl.value = deviceName;
    }
    if (wattEl && Number.isFinite(watt) && watt > 0) {
      wattEl.value = Math.round(watt);
    }
    if (hoursEl && Number.isFinite(watt) && watt > 0 && Number.isFinite(dailyKwh) && dailyKwh > 0) {
      var inferredHours = (dailyKwh * 1000) / watt;
      if (Number.isFinite(inferredHours) && inferredHours > 0) {
        var roundedHours = Math.round(inferredHours * 10) / 10;
        hoursEl.value = String(Math.max(0, Math.min(24, roundedHours)));
      }
    }
  }
  if (uploadBtnEl) {
    uploadBtnEl.addEventListener("click", function (e) {
      e.preventDefault();
      fileEl.click();
    });
  }
  fileEl.addEventListener("change", function () {
    var file = fileEl.files && fileEl.files[0];
    if (!file) return;
    selectedFile = file;
    var reader = new FileReader();
    reader.onload = function (event) {
      pendingImage = String(event.target && event.target.result ? event.target.result : "");
      setUploadLabelSelected();
    };
    reader.readAsDataURL(file);
  });
  if (analyzeBtnEl) {
    analyzeBtnEl.addEventListener("click", function () {
      var nameText = nameEl ? String(nameEl.value || "").trim() : "";
      if (!nameText) {
        showToast("اكتب اسم الجهاز قبل التحليل", { type: "error" });
        return;
      }
      var hoursText = hoursEl ? String(hoursEl.value || "").trim() : "";
      if (!hoursText) {
        showToast("اكتب ساعات التشغيل قبل التحليل", { type: "error" });
        return;
      }
      var hoursNumber = Number(hoursText);
      if (!Number.isFinite(hoursNumber) || hoursNumber < 0 || hoursNumber > 24) {
        showToast("ساعات التشغيل لازم تكون بين 0 و 24", { type: "error" });
        return;
      }
      if (!selectedFile) {
        showToast("اختَر صورة الجهاز أولاً", { type: "error" });
        return;
      }
      var fd = new FormData();
      fd.append("image", selectedFile);
      fd.append("hours", String(hoursNumber));
      var oldHtml = analyzeBtnEl.innerHTML;
      analyzeBtnEl.disabled = true;
      analyzeBtnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جاري التحليل...';
      if (resultEl) {
        resultEl.innerHTML = '<p class="analysis-result-loading">جاري تحليل الصورة...</p>';
      }
      (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve())
        .then(function () {
          return (window.VS_API ? window.VS_API.apiFetch : fetch)("/api/devices/analyze/", {
            method: "POST",
            body: fd,
            credentials: "same-origin",
          });
        })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) {
              throw new Error((data && (data.detail || data.error)) || "فشل تحليل الصورة");
            }
            return data;
          });
        })
        .then(function (data) {
          renderAnalysisResult(data);
          autoFillFormFromAnalysis(data);
          showToast("تم تحليل الصورة بنجاح", { type: "success" });
        })
        .catch(function (err) {
          if (resultEl) {
            resultEl.innerHTML = '<p class="analysis-result-error">تعذر تحليل الصورة.</p>';
          }
          showToast((err && err.message) || "تعذر تحليل الصورة", { type: "error" });
        })
        .finally(function () {
          analyzeBtnEl.disabled = false;
          analyzeBtnEl.innerHTML = oldHtml;
        });
    });
  }
  formEl.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = String(nameEl.value || "").trim();
    if (!name) {
      showToast("اكتب اسم الجهاز", { type: "error" });
      return;
    }
    var watt = wattEl ? Math.max(0, parseInt(wattEl.value, 10) || 0) : 0;
    var hoursVal = hoursEl && String(hoursEl.value || "").trim();
    var hours = hoursVal ? Number(hoursVal) : 4;
    (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve())
      .then(function () {
        return (window.VS_API ? window.VS_API.apiFetch : fetch)("/api/devices/", {
          method: "POST",
          body: JSON.stringify({
            name: name,
            image: pendingImage,
            isOn: true,
            count: 1,
            hours: hours,
            watt: watt,
            includeInUsage: true,
          }),
        });
      })
      .then(function (res) {
        if (!res.ok) {
          return res.json().then(function (data) {
            throw new Error((data && data.error) || "bad");
          });
        }
        return res.json();
      })
      .then(function () {
        formEl.reset();
        pendingImage = "";
        selectedFile = null;
        resetUploadLabel();
        if (resultEl) resultEl.innerHTML = "";
        showToast("تم اضافة الجهاز بنجاح", { type: "success" });
        try {
            var q = JSON.parse(localStorage.getItem("VS_EVENT_LOG_QUEUE") || "[]");
            q.push({ id: "log_" + Date.now(), type: "success", msg: "تم إضافة جهاز جديد: " + name });
            localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(q));
        } catch(e) {}
        setTimeout(function () {
          window.location.href = "devices.html";
        }, 650);
      })
      .catch(function () {
        showToast("حدث خطأ أثناء حفظ الجهاز أو تجاوزت الحد الأقصى (100 جهاز).", { type: "error" });
      });
  });
})();
