(function () {
  var formEl = document.getElementById("meterForm");
  var fileEl = document.getElementById("meter-file-upload");
  var nameEl = document.getElementById("meterName");
  var uploadBtnEl = document.getElementById("meterUploadBtn");
  var analyzeBtnEl = document.getElementById("meterAnalyzeBtn");
  var resultEl = document.getElementById("meterAnalysisResult");

  if (!formEl || !fileEl || !nameEl) return;

  var pendingPhoto = "";
  var selectedFile = null;

  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }

  function ensureCsrf() {
    return window.VS_API && window.VS_API.ensureCsrf ? window.VS_API.ensureCsrf() : Promise.resolve();
  }

  function setUploadDone() {
    if (uploadBtnEl) {
      uploadBtnEl.innerHTML = '<i class="fa-solid fa-check"></i><span>تم رفع الصورة</span>';
    }
  }

  function renderMeterResult(data) {
    if (!resultEl) return;

    resultEl.innerHTML =
      '<div class="analysis-result-card">' +
      "<h3>نتيجة تحليل العداد</h3>" +
      "<p><strong>نوع العداد:</strong> " + String(data.meter_type || "unknown") + "</p>" +
      "<p><strong>القراءة الحالية:</strong> " + (data.reading_kwh == null ? "-" : String(data.reading_kwh)) + " ك.و.س</p>" +
      "<p><strong>رقم العداد:</strong> " + String(data.meter_serial || "-") + "</p>" +
      "<p><strong>الثقة:</strong> " + Math.round(Number(data.confidence || 0) * 100) + "%</p>" +
      "</div>";
  }

  function autoFillNameFromResult(data) {
    var type = String((data && data.meter_type) || "عداد").trim();
    var reading = data && data.reading_kwh != null ? String(data.reading_kwh) : "";
    if (!String(nameEl.value || "").trim()) {
      nameEl.value = reading ? ("عداد " + type + " - قراءة " + reading) : ("عداد " + type);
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
      pendingPhoto = String(event.target && event.target.result ? event.target.result : "");
      setUploadDone();
    };
    reader.readAsDataURL(file);
  });

  if (analyzeBtnEl) {
    analyzeBtnEl.addEventListener("click", function () {
      if (!selectedFile) {
        showToast("اختَر صورة العداد أولاً", { type: "error" });
        return;
      }
      var fd = new FormData();
      fd.append("image", selectedFile);

      var oldHtml = analyzeBtnEl.innerHTML;
      analyzeBtnEl.disabled = true;
      analyzeBtnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جاري التحليل...';
      if (resultEl) {
        resultEl.innerHTML = '<p class="analysis-result-loading">جاري تحليل صورة العداد...</p>';
      }

      ensureCsrf()
        .then(function () {
          return api()("/api/meter/analyze/", {
            method: "POST",
            body: fd,
            credentials: "same-origin",
          });
        })
        .then(function (r) {
          return r.json().then(function (data) {
            if (!r.ok) throw new Error((data && data.error) || "فشل تحليل صورة العداد");
            return data;
          });
        })
        .then(function (data) {
          renderMeterResult(data);
          autoFillNameFromResult(data);
          showToast("تم تحليل صورة العداد بنجاح", { type: "success" });
        })
        .catch(function (err) {
          if (resultEl) {
            resultEl.innerHTML = '<p class="analysis-result-error">تعذر تحليل صورة العداد.</p>';
          }
          showToast((err && err.message) || "تعذر تحليل صورة العداد", { type: "error" });
        })
        .finally(function () {
          analyzeBtnEl.disabled = false;
          analyzeBtnEl.innerHTML = oldHtml;
        });
    });
  }

  function hydrate() {
    api()("/api/meter/")
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        return r.json();
      })
      .then(function (data) {
        var item = data && data.item ? data.item : null;
        if (!item) return;
        if (item.name) nameEl.value = item.name;
        if (item.photo) {
          pendingPhoto = item.photo;
          setUploadDone();
        }
      })
      .catch(function () {});
  }

  formEl.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = String(nameEl.value || "").trim();
    if (!name) {
      showToast("اكتب اسماً أو ملاحظة للعداد", { type: "error" });
      return;
    }
    ensureCsrf()
      .then(function () {
        return api()("/api/meter/", {
          method: "POST",
          body: JSON.stringify({ name: name, photo: pendingPhoto || "" }),
        });
      })
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        showToast("تم حفظ بيانات العداد.", { type: "success" });
        if (resultEl) resultEl.innerHTML = "";
      })
      .catch(function () {
        showToast("حدث خطأ أثناء حفظ بيانات العداد.", { type: "error" });
      });
  });

  ensureCsrf().then(function () {
    hydrate();
  });
})();
