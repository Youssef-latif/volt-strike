(function () {
  var emptyEl = document.getElementById("usageEmpty");
  var contentEl = document.getElementById("usageContent");
  var gridEl = document.getElementById("usageDeviceGrid");
  if (!contentEl || !emptyEl || !gridEl) return;
  function api() {
    return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch;
  }
  var selectedIndex = 0;
  var viewMode = "summary";
  var graphMode = "all";
  var period = "month";
  var baseDevices = [];
  var simDevices = [];
  var emptyEl = document.getElementById("usageEmpty");
  var contentEl = document.getElementById("usageContent");
  var gridEl = document.getElementById("usageDeviceGrid");
  var periodLabelEl = document.getElementById("usagePeriodLabel");
  var periodMonthBtn = document.getElementById("usagePeriodMonth");
  var periodWeekBtn = document.getElementById("usagePeriodWeek");
  var periodYearBtn = document.getElementById("usagePeriodYear");
  var usageStatsScope = document.getElementById("usageStatsScope");
  var statLabelWatt = document.getElementById("statLabelWatt");
  var statLabelKwh = document.getElementById("statLabelKwh");
  var statLabelCost = document.getElementById("statLabelCost");
  var statTotalWatt = document.getElementById("statTotalWatt");
  var statTotalKwh = document.getElementById("statTotalKwh");
  var statTotalCost = document.getElementById("statTotalCost");
  var statTopDrainer = document.getElementById("statTopDrainer");
  var statDailyCost = document.getElementById("statDailyCost");
  var currentTierName = document.getElementById("currentTierName");
  var tierRemainingText = document.getElementById("tierRemainingText");
  var tierProgressBar = document.getElementById("tierProgressBar");
  var detailImage = document.getElementById("detailImage");
  var detailName = document.getElementById("detailName");
  var detailKwh = document.getElementById("detailKwh");
  var detailCost = document.getElementById("detailCost");
  var tipsList = document.getElementById("tipsList");
  var baselineWatt = document.getElementById("baselineWatt");
  var baselineHours = document.getElementById("baselineHours");
  var baselineCount = document.getElementById("baselineCount");
  var canvasMaster = document.getElementById("usageMasterChart");
  var masterChartInstance = null;
  var graphModeAllBtn = document.getElementById("graphModeAll");
  var graphModeSingleBtn = document.getElementById("graphModeSingle");
  var masterGraphTitle = document.getElementById("masterGraphTitle");
  var simTogglePower = document.getElementById("simTogglePower");
  var simSliderHours = document.getElementById("simSliderHours");
  var simHoursVal = document.getElementById("simHoursVal");
  var simInputWatt = document.getElementById("simInputWatt");
  var simWattMinus = document.getElementById("simWattMinus");
  var simWattPlus = document.getElementById("simWattPlus");
  var simSaveBtn = document.getElementById("simSaveBtn");
  var simBaselineBox = document.getElementById("simBaselineBox");
  var simBaselineTitle = document.getElementById("simBaselineTitle");
  var simBaselineValue = document.getElementById("simBaselineValue");
  var simulatorImpactPane = document.getElementById("simulatorImpactPane");
  var PLACEHOLDER_IMG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='380'%3E%3Crect width='100%25' height='100%25' fill='%230a1a18'/%3E%3Ctext x='50%25' y='50%25' fill='%23d0d8d5' font-family='Arial' font-size='28' text-anchor='middle' dominant-baseline='middle'%3ENo Device Image%3C/text%3E%3C/svg%3E";
  var TIPS_GENERAL = [
    "تذكر فصل الأجهزة من القابس عند عدم الاستخدام لتجنب استهلاك الكهرباء غير المرئي (Phantom Load).",
    "احرص على ألا تترك الشواحن متصلة دائمًا.",
    "قم بتنظيف فلاتر الأجهزة الكهربائية (كالتكييف) بانتظام للحفاظ على الكفاءة.",
  ];
  function periodDays() {
    if (period === "week") return 7;
    if (period === "year") return 365;
    return 30;
  }
  function periodLabel() {
    if (period === "week") return "أسبوعي";
    if (period === "year") return "سنوي";
    return "شهري";
  }
  function formatMoney(n) {
    return (Math.round(n * 100) / 100).toFixed(2);
  }
  function isIncluded(d) {
    return d.includeInUsage !== false;
  }
  function inView(d, mode) {
    if (mode === "all") return true;
    return isIncluded(d);
  }
  function parseHours(h) {
    if (h == null) return 4;
    if (typeof h === "number" && !isNaN(h)) return Math.min(24, Math.max(0, h));
    var s = String(h).trim();
    var m = s.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/);
    if (m) {
      var a = parseFloat(m[1].replace(",", "."));
      var b = parseFloat(m[2].replace(",", "."));
      if (!isNaN(a) && !isNaN(b)) return Math.min(24, Math.max(0, (a + b) / 2));
    }
    var n = parseFloat(s.replace(",", "."));
    return isNaN(n) ? 4 : Math.min(24, Math.max(0, n));
  }
  function deviceMonthlyKwh(d) {
    if (d.isOn === false) return 0;
    var w = Math.max(0, Number(d.watt) || 0);
    var h = parseHours(d.hours);
    var c = Math.max(1, Number(d.count) || 1);
    return (w / 1000) * h * periodDays() * c;
  }
  function sumKwhView(devicesArray, mode) {
    var t = 0;
    for (var i = 0; i < devicesArray.length; i++) {
      if (!inView(devicesArray[i], mode)) continue;
      t += deviceMonthlyKwh(devicesArray[i]);
    }
    return t;
  }
  function egyptResidentialCost(kwh) {
    var r = Math.max(0, Number(kwh) || 0);
    var cost = 0;
    function take(chunk, price) {
      if (r <= 0) return;
      var c = Math.min(r, chunk);
      cost += c * price;
      r -= c;
    }
    take(50, 0.48);
    take(50, 0.58);
    take(100, 0.77);
    take(150, 1.06);
    take(300, 1.28);
    take(350, 1.35);
    if (r > 0) cost += r * 1.45;
    return cost;
  }
  function allocatedCostForDevice(devicesArray, index, mode) {
    if (!inView(devicesArray[index], mode)) return 0;
    var totalK = sumKwhView(devicesArray, mode);
    if (totalK <= 0) return 0;
    var bill = egyptResidentialCost(totalK);
    var k = deviceMonthlyKwh(devicesArray[index]);
    return bill * (k / totalK);
  }
  function cloneDevices(devs) {
      return devs.map(function(d) { return Object.assign({}, d); });
  }
  function fetchDevices() {
    return api()("/api/devices/")
      .then(function (r) {
        if (!r.ok) throw new Error("bad");
        return r.json();
      })
      .then(function (data) {
        baseDevices = (data && data.items) || [];
        simDevices = cloneDevices(baseDevices);
        refreshSimulatorState();
      })
      .catch(function () {
        baseDevices = [];
        simDevices = [];
        refreshSimulatorState();
      });
  }
  function updateTierProgress(totalKwh) {
      if(!tierProgressBar) return;
      var tiers = [
          { max: 50, name: "الشريحة الأولى (0 - 50)" },
          { max: 100, name: "الشريحة الثانية (51 - 100)" },
          { max: 200, name: "الشريحة الثالثة (0 - 200)" },
          { max: 350, name: "الشريحة الرابعة (201 - 350)" },
          { max: 650, name: "الشريحة الخامسة (351 - 650)" },
          { max: 1000, name: "الشريحة السادسة (651 - 1000)" },
          { max: 9999, name: "الشريحة السابعة (أكثر من 1000)" }
      ];
      var kwh = Math.max(0, Number(totalKwh) || 0);
      var current = tiers[0];
      for(var i=0; i<tiers.length; i++) {
          if(kwh <= tiers[i].max) { current = tiers[i]; break; }
      }
      if(currentTierName) currentTierName.textContent = current.name;
      var maxScale = 1000;
      var pct = Math.min(100, (kwh / maxScale) * 100);
      tierProgressBar.style.width = pct + "%";
      if(tierRemainingText) {
          if(current.max > 2000) {
              tierRemainingText.textContent = "أعلى شريحة استهلاك!";
              tierRemainingText.style.color = "#ef4444";
          } else {
              tierRemainingText.textContent = "متبقي " + Math.round(current.max - kwh) + " ك.و.س للشريحة " + (tiers.indexOf(current) + 2);
              tierRemainingText.style.color = "rgba(255,255,255,0.5)";
          }
      }
  }
  function tipsForDevice(d) {
      var w = Number(d.watt) || 0;
      var h = parseHours(d.hours);
      var list = [];
      var n = (d.name || "").toLowerCase();
      var isAC = n.includes("تكييف") || n.includes("ac");
      var isFridge = n.includes("ثلاج") || n.includes("fridge");
      var isHeater = n.includes("دفاي") || n.includes("سخان") || n.includes("heater");
      var isTV = n.includes("تلفز") || n.includes("شاش") || n.includes("tv");
      var isLight = n.includes("لمب") || n.includes("اضاء") || n.includes("light");
      if (isAC) {
          list.push("💡 تأكد من غلق النوافذ والأبواب لإحكام البرودة.");
          list.push("⚙️ اضبط التكييف على 24°، كل درجة أقل تزيد الاستهلاك 10%.");
      } else if (isFridge) {
          list.push("💡 اترك مسافة خلف الثلاجة للتهوية الجيدة.");
      } else if (isHeater) {
          list.push("🔥 شغل السخان قبل الاستخدام بوقت قصير فقط.");
      } else if (isTV) {
          list.push("📺 قلل إضاءة الشاشة (Brightness) لتوفير حوالي 20% من طاقتها.");
      } else if (isLight) {
          list.push("💡 استبدل أي لمبة بإضاءة LED، تستهلك أقل بـ 80%.");
      } else {
          list = TIPS_GENERAL.slice();
      }
      if (w > 1500) list.unshift("⚠️ تحذير: جهاز عالٍ القدرة (" + w + " وات).");
      if (h > 12 && w > 100) list.unshift("⏳ هذا الجهاز يعمل لأكثر من 12 ساعة يومياً.");
      if (d.isOn === false) list.unshift("🛑 الجهاز متوقف حالياً.");
      return list;
  }
  function drawMasterChart(devices, selectedIdx, mode) {
      if (!canvasMaster) return;
      var ctx2d = canvasMaster.getContext("2d");
      var wrap = canvasMaster.parentElement;
      if (graphMode === "single") {
          var d = devices[selectedIdx];
          if (masterGraphTitle && d) {
              masterGraphTitle.innerHTML = '<i class="fa-solid fa-microchip"></i> تحليل ' + (d.name || "الجهاز");
          }
          if (masterChartInstance) { masterChartInstance.destroy(); masterChartInstance = null; }
          if (!d) {
              ctx2d.clearRect(0,0,canvasMaster.width, canvasMaster.height);
              return;
          }
          var w = Number(d.watt) || 0;
          var k = deviceMonthlyKwh(d);
          var c = egyptResidentialCost(k);
          if(wrap) { wrap.style.height = "260px"; }
          masterChartInstance = new window.Chart(ctx2d, {
              type: 'bar',
              data: {
                  labels: ['القدرة (وات)', 'الاستهلاك الشهري (ك.و.س)', 'التكلفة التقديرية (ج.م)'],
                  datasets: [{
                      data: [w, k, c],
                      backgroundColor: [
                          'rgba(255, 255, 255, 0.4)',
                          'rgba(64, 138, 113, 0.4)',
                          'rgba(64, 138, 113, 0.9)'
                      ],
                      borderColor: [
                          'rgba(255, 255, 255, 0.8)',
                          'rgba(64, 138, 113, 0.8)',
                          'rgba(64, 138, 113, 1)'
                      ],
                      borderWidth: 1,
                      borderRadius: 6,
                      barPercentage: 0.5
                  }]
              },
              options: {
                  indexAxis: 'y',
                  responsive: true,
                  maintainAspectRatio: false,
                  animation: { duration: 400 },
                  layout: { padding: { left: 10, right: 30, top: 10, bottom: 10 } },
                  plugins: {
                      legend: { display: false },
                      tooltip: {
                          backgroundColor: 'rgba(9, 20, 19, 0.95)',
                          titleFont: { family: 'Outfit', size: 14 },
                          bodyFont: { family: 'Outfit', size: 14, weight: 'bold' },
                          padding: 12,
                          displayColors: false,
                          callbacks: {
                              label: function(ctxInfo) {
                                  var val = Math.round(ctxInfo.raw * 10)/10;
                                  if(ctxInfo.dataIndex === 0) return val + ' وات';
                                  if(ctxInfo.dataIndex === 1) return val + ' ك.و.س';
                                  return val + ' ج.م';
                              }
                          }
                      }
                  },
                  scales: {
                      x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: 'rgba(255, 255, 255, 0.6)' } },
                      y: { grid: { display: false }, ticks: { color: 'rgba(255, 255, 255, 0.85)', font: { family: 'Outfit', size: 14, weight: 'bold' } } }
                  }
              }
          });
          return;
      }
      if (masterGraphTitle) {
          masterGraphTitle.innerHTML = '<i class="fa-solid fa-chart-simple"></i> مقارنة الاستهلاك (ك.و.س)';
      }
      var list = [];
      for (var i = 0; i < devices.length; i++) {
        if (!inView(devices[i], mode)) continue;
        list.push({
          index: i,
          name: devices[i].name || "جهاز",
          kwh: deviceMonthlyKwh(devices[i]),
        });
      }
      list.sort(function (a, b) {
        return b.kwh - a.kwh;
      });
      var wrap = canvasMaster.parentElement;
      var ctx2d = canvasMaster.getContext("2d");
      if (list.length === 0) {
          if (masterChartInstance) { masterChartInstance.destroy(); masterChartInstance = null; }
          ctx2d.clearRect(0,0,canvasMaster.width, canvasMaster.height);
          ctx2d.fillStyle = "rgba(255,255,255,0.5)";
          ctx2d.font = "600 15px Outfit, system-ui, sans-serif";
          ctx2d.textAlign = "center";
          ctx2d.fillText("لا توجد بيانات لهذه الأجهزة", canvasMaster.width / 2 || 300, canvasMaster.height / 2 || 150);
          return;
      }
      var n = list.length;
      var rowH = 45;
      var pad = 80;
      var targetHeight = Math.max(300, n * rowH + pad);
      if(wrap) { wrap.style.height = targetHeight + "px"; }
      var labels = list.map(function(item) { return item.name.length > 20 ? item.name.slice(0, 19) + '…' : item.name; });
      var dataVals = list.map(function(item) { return Math.round(item.kwh * 10) / 10; });
      var bgColors = list.map(function(item) {
          return (item.index === selectedIdx) ? "rgba(79, 163, 134, 0.9)" : "rgba(64, 138, 113, 0.35)";
      });
      var borderColors = list.map(function(item) {
          return (item.index === selectedIdx) ? "rgba(255, 255, 255, 0.8)" : "rgba(64, 138, 113, 0.8)";
      });
      if (masterChartInstance) masterChartInstance.destroy();
      masterChartInstance = new window.Chart(ctx2d, {
          type: 'bar',
          data: {
              labels: labels,
              datasets: [{
                  data: dataVals,
                  backgroundColor: bgColors,
                  borderColor: borderColors,
                  borderWidth: 1,
                  borderRadius: 6,
                  barPercentage: 0.6,
                  categoryPercentage: 0.8
              }]
          },
          options: {
              indexAxis: 'y',
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: 400, easing: 'easeOutQuart' },
              layout: { padding: { left: 10, right: 30, top: 10, bottom: 10 } },
              plugins: {
                  legend: { display: false },
                  tooltip: {
                      backgroundColor: 'rgba(9, 20, 19, 0.95)',
                      titleFont: { family: 'Outfit', size: 14 },
                      bodyFont: { family: 'Outfit', size: 13, weight: 'bold' },
                      padding: 12,
                      borderColor: 'rgba(64, 138, 113, 0.5)',
                      borderWidth: 1,
                      displayColors: false,
                      callbacks: { label: function(ctxInfo) { return ctxInfo.formattedValue + ' ك.و.س'; } }
                  }
              },
              scales: {
                  x: {
                      grid: { color: 'rgba(255, 255, 255, 0.05)' },
                      ticks: { color: 'rgba(255, 255, 255, 0.6)', font: { family: 'Outfit', size: 12 } },
                      title: { display: true, text: 'استهلاك المقدر (ك.و.س)', color: 'rgba(255,255,255,0.4)', font: { family: 'Outfit', size: 13 } }
                  },
                  y: {
                      grid: { display: false },
                      ticks: { color: 'rgba(255, 255, 255, 0.85)', font: { family: 'Outfit', size: 14, weight: 'bold' } }
                  }
              }
          }
      });
  }
  function renderDeviceGrid() {
      if(!gridEl) return;
      gridEl.innerHTML = "";
      simDevices.forEach(function (device, index) {
          var inc = isIncluded(device);
          var card = document.createElement("article");
          card.className = "usage-device-card" + (selectedIndex === index ? " is-selected" : "") + (inc ? "" : " is-excluded");
          card.setAttribute("role", "listitem");
          card.setAttribute("data-index", String(index));
          card.tabIndex = 0;
          var imgSrc = device.image || PLACEHOLDER_IMG;
          card.innerHTML =
              '<label class="usage-device-card__check-wrap" for="usage-inc-' + index + '">' +
              '<input type="checkbox" id="usage-inc-' + index + '" class="usage-device-card__check" data-include="' + index + '" ' + (inc ? "checked" : "") + ' title="في الملخص">' +
              "<span>في الملخص</span></label>" +
              '<img class="usage-device-card__img" src="' + imgSrc + '" alt="">' +
              '<span class="usage-device-card__name">' + (device.name || "جهاز") + "</span>";
          gridEl.appendChild(card);
      });
  }
  function refreshSimulatorState() {
      if (baseDevices.length === 0) {
          emptyEl.hidden = false;
          contentEl.hidden = true;
          return;
      }
      emptyEl.hidden = true;
      contentEl.hidden = false;
      if (selectedIndex >= simDevices.length) selectedIndex = 0;
      var baselineKwh = sumKwhView(baseDevices, viewMode);
      var baselineCost = egyptResidentialCost(baselineKwh);
      var simKwh = sumKwhView(simDevices, viewMode);
      var simCost = egyptResidentialCost(simKwh);
      var totalW = 0;
      var topDrainer = null;
      var maxDrain = -1;
      for (var j = 0; j < simDevices.length; j++) {
          var dj = simDevices[j];
          if (!inView(dj, viewMode)) continue;
          if (dj.isOn !== false) {
              totalW += Math.max(0, Number(dj.watt) || 0) * Math.max(1, Number(dj.count) || 1);
              var hw = deviceMonthlyKwh(dj);
              if (hw > maxDrain) {
                  maxDrain = hw;
                  topDrainer = dj.name || "جهاز";
              }
          }
      }
      if (statTotalWatt) statTotalWatt.textContent = Math.round(totalW) + " W";
      if (statTotalKwh) statTotalKwh.textContent = formatMoney(simKwh);
      if (statTotalCost) statTotalCost.textContent = formatMoney(simCost);
      if (statTopDrainer) statTopDrainer.textContent = topDrainer ? topDrainer : "—";
      if (statDailyCost) statDailyCost.textContent = formatMoney(simCost / periodDays());
      if (periodLabelEl) periodLabelEl.textContent = periodLabel();
      updateTierProgress(simKwh);
      renderDeviceGrid();
      if (typeof window.Chart !== "undefined" && canvasMaster) {
          drawMasterChart(simDevices, selectedIndex, viewMode);
      }
      var diffCost = baselineCost - simCost;
      if (simBaselineBox && simBaselineValue) {
          if (Math.abs(diffCost) > 0.05) {
              simBaselineBox.hidden = false;
              simSaveBtn.hidden = false;
              if (diffCost > 0) {
                  simBaselineTitle.textContent = "توفير المحاكاة";
                  simBaselineValue.textContent = "+" + formatMoney(diffCost) + " ج.م";
                  simBaselineValue.style.color = "var(--vs-accent)";
                  simBaselineBox.style.borderColor = "var(--vs-accent)";
              } else {
                  simBaselineTitle.textContent = "زيادة التكلفة بالمحاكاة";
                  simBaselineValue.textContent = formatMoney(Math.abs(diffCost)) + " ج.م";
                  simBaselineValue.style.color = "#ef4444";
                  simBaselineBox.style.borderColor = "#ef4444";
              }
          } else {
              simBaselineBox.hidden = true;
              simSaveBtn.hidden = true;
          }
      }
      var dOrig = baseDevices[selectedIndex];
      var d = simDevices[selectedIndex];
      if (dOrig) {
          if (baselineWatt) baselineWatt.textContent = (dOrig.watt || 0) + " W";
          if (baselineHours) baselineHours.textContent = parseHours(dOrig.hours);
          if (baselineCount) baselineCount.textContent = Math.max(1, Number(dOrig.count) || 1);
      }
      if (d) {
          if (detailImage) detailImage.src = d.image || PLACEHOLDER_IMG;
          if (detailName) detailName.textContent = d.name || "جهاز";
          if (simTogglePower) simTogglePower.checked = (d.isOn !== false);
          if (simSliderHours && document.activeElement !== simSliderHours) {
              simSliderHours.value = parseHours(d.hours);
          }
          if (simHoursVal) simHoursVal.textContent = String(parseHours(d.hours)) + " ساعة";
          if (simInputWatt && document.activeElement !== simInputWatt) {
              simInputWatt.value = Math.max(0, Number(d.watt) || 0);
          }
          if (detailKwh) detailKwh.textContent = formatMoney(deviceMonthlyKwh(d)) + " ك.و.س";
          if (detailCost) detailCost.textContent = inView(d, viewMode) ? formatMoney(allocatedCostForDevice(simDevices, selectedIndex, viewMode)) + " ج.م" : "— (خارج الملخص)";
          if (tipsList) {
              tipsList.innerHTML = "";
              tipsForDevice(d).forEach(function(t) {
                  var li = document.createElement("li");
                  li.textContent = t;
                  tipsList.appendChild(li);
              });
          }
          if (simulatorImpactPane) {
              simulatorImpactPane.style.display = (d.isOn !== false) ? "" : "none";
          }
      }
  }
  if (simSliderHours) {
      simSliderHours.addEventListener("input", function() {
          var hs = parseFloat(this.value) || 0;
          simDevices[selectedIndex].hours = String(hs);
          refreshSimulatorState();
      });
  }
  if (simInputWatt) {
      simInputWatt.addEventListener("input", function() {
          var w = parseInt(this.value) || 0;
          simDevices[selectedIndex].watt = w;
          refreshSimulatorState();
      });
  }
  if (simWattMinus) {
      simWattMinus.addEventListener("click", function() {
          var w = Math.max(0, (parseInt(simInputWatt.value) || 0) - 50);
          simDevices[selectedIndex].watt = w;
          refreshSimulatorState();
      });
  }
  if (simWattPlus) {
      simWattPlus.addEventListener("click", function() {
          var w = (parseInt(simInputWatt.value) || 0) + 50;
          simDevices[selectedIndex].watt = w;
          refreshSimulatorState();
      });
  }
  if (simTogglePower) {
    simTogglePower.addEventListener("change", function () {
      var dOrig = baseDevices[selectedIndex];
      var d = simDevices[selectedIndex];
      if (d) {
        d.isOn = this.checked;
        refreshSimulatorState();
        if (dOrig) {
          (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve())
            .then(function() {
                return api()("/api/devices/" + dOrig.id + "/", {
                    method: "PATCH",
                    body: JSON.stringify({ isOn: d.isOn })
                });
            })
            .then(function() {
                dOrig.isOn = d.isOn;
                try {
                    var q = JSON.parse(localStorage.getItem("VS_EVENT_LOG_QUEUE") || "[]");
                    q.push({ id: "log_" + Date.now(), type: d.isOn ? "success" : "danger", msg: (d.isOn ? "تم تشغيل من المحاكي: " : "تم إيقاف من المحاكي: ") + d.name });
                    localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(q));
                } catch(e) {}
            })
            .catch(function(e) { console.error("Toggle API error", e); });
        }
      }
    });
  }
  if (graphModeAllBtn && graphModeSingleBtn) {
      graphModeAllBtn.addEventListener("click", function() {
          graphMode = "all";
          graphModeAllBtn.classList.add("is-active");
          graphModeSingleBtn.classList.remove("is-active");
          refreshSimulatorState();
      });
      graphModeSingleBtn.addEventListener("click", function() {
          graphMode = "single";
          graphModeSingleBtn.classList.add("is-active");
          graphModeAllBtn.classList.remove("is-active");
          refreshSimulatorState();
      });
  }
  if (simSaveBtn) {
      simSaveBtn.addEventListener("click", function() {
          var dOrig = baseDevices[selectedIndex];
          var dSim = simDevices[selectedIndex];
          var payload = {
              isOn: dSim.isOn,
              watt: dSim.watt,
              hours: dSim.hours
          };
          var id = dOrig.id;
          (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve())
            .then(function() {
                return api()("/api/devices/" + id + "/", {
                    method: "PATCH",
                    body: JSON.stringify(payload)
                });
            })
            .then(function() {
                var oldText = simSaveBtn.innerHTML;
                simSaveBtn.innerHTML = '<i class="fa-solid fa-check"></i> تم الحفظ!';
                simSaveBtn.classList.add("btn-accent");
                try {
                    var q2 = JSON.parse(localStorage.getItem("VS_EVENT_LOG_QUEUE") || "[]");
                    q2.push({ id: "log_" + Date.now(), type: "info", msg: "تم حفظ تغييرات لاستهلاك: " + dOrig.name });
                    localStorage.setItem("VS_EVENT_LOG_QUEUE", JSON.stringify(q2));
                } catch(e) {}
                setTimeout(function() {
                    simSaveBtn.innerHTML = oldText;
                    simSaveBtn.classList.remove("btn-accent");
                    fetchDevices();
                }, 1500);
            })
            .catch(function(e) {
                alert("حدث خطأ أثناء الحفظ");
                console.error(e);
            });
      });
  }
  gridEl.addEventListener("click", function (e) {
    if (e.target.closest(".usage-device-card__check-wrap")) return;
    var card = e.target.closest(".usage-device-card");
    if (!card) return;
    var idx = Number(card.getAttribute("data-index"));
    if (isNaN(idx)) return;
    selectedIndex = idx;
    refreshSimulatorState();
  });
  gridEl.addEventListener("change", function (e) {
    var t = e.target;
    if (!t || t.type !== "checkbox" || !t.getAttribute("data-include")) return;
    e.stopPropagation();
    var index = Number(t.getAttribute("data-include"));
    if (isNaN(index)) return;
    var id = baseDevices[index].id;
    (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve())
      .then(function () {
        return api()("/api/devices/" + id + "/", {
          method: "PATCH",
          body: JSON.stringify({ includeInUsage: !!t.checked }),
        });
      })
      .then(function () {
        fetchDevices();
      });
  });
  function setPeriod(nextPeriod) {
    period = nextPeriod === "week" || nextPeriod === "year" ? nextPeriod : "month";
    if (periodMonthBtn) periodMonthBtn.classList.toggle("is-active", period === "month");
    if (periodWeekBtn) periodWeekBtn.classList.toggle("is-active", period === "week");
    if (periodYearBtn) periodYearBtn.classList.toggle("is-active", period === "year");
    refreshSimulatorState();
  }
  if (periodMonthBtn) periodMonthBtn.addEventListener("click", function () { setPeriod("month"); });
  if (periodWeekBtn) periodWeekBtn.addEventListener("click", function () { setPeriod("week"); });
  if (periodYearBtn) periodYearBtn.addEventListener("click", function () { setPeriod("year"); });
  (window.VS_API ? window.VS_API.ensureCsrf() : Promise.resolve()).then(function () {
    fetchDevices();
  });
})();
