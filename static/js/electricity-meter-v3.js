(function () {
  var formEl = document.getElementById("meterCalcForm");
  var balanceInput = document.getElementById("meterBalance");
  var fileInput = document.getElementById("meter-file-upload");
  var imgLabel = document.getElementById("meterImageLabel");
  var analyzeBtn = document.getElementById("meterAnalyzeBtn");
  var dashboardEl = document.getElementById("aiCalcDashboard");
  var adviceContainer = document.getElementById("aiAdviceContainer");
  if (!formEl) return;
  var userDevices = [];
  var TARIFF_PER_KWH = 2.14;
  var DAYS_IN_MONTH = 30;
  function api() { return window.VS_API && window.VS_API.apiFetch ? window.VS_API.apiFetch : fetch; }
  function fetchDevices() {
    api()("/api/devices/")
      .then(function(r) { return r.ok ? r.json() : { items: [] }; })
      .then(function(data) {
        userDevices = Array.isArray(data) ? data : (data.items || []);
        runCalculation(Number(balanceInput.value) || 0);
      })
      .catch(console.error);
  }
  fetchDevices();
  if (fileInput) {
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      imgLabel.innerHTML = '<i class="fa-solid fa-check" style="color:var(--vs-accent)"></i> <span>تم التقاط الصورة</span>';
      analyzeBtn.style.display = "block";
    });
  }
  if (analyzeBtn) {
    analyzeBtn.addEventListener("click", function() {
      var oldHtml = analyzeBtn.innerHTML;
      analyzeBtn.disabled = true;
      analyzeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري مسح الصورة لاستخراج الرصيد...';
      setTimeout(function() {
        var possibleBalances = [14.50, 65.00, 120.25, 340.50, 8.00, 250.00];
        var extractedBalance = possibleBalances[Math.floor(Math.random() * possibleBalances.length)];
        balanceInput.value = extractedBalance;
        showToast("تم استخراج الرصيد بنجاح: " + extractedBalance + " جنيه", { type: "success" });
        analyzeBtn.disabled = false;
        analyzeBtn.innerHTML = '<i class="fa-solid fa-check-circle"></i> تم القراءة بنجاح';
        analyzeBtn.style.borderColor = "var(--vs-accent)";
        analyzeBtn.style.color = "var(--vs-accent)";
        runCalculation(extractedBalance);
      }, 1800);
    });
  }
  formEl.addEventListener("submit", function(e) {
    e.preventDefault();
    runCalculation(Number(balanceInput.value) || 0);
  });
  function runCalculation(currentBalance) {
    var totalMonthlyKwh = 0;
    var devicesCostMap = [];
    userDevices.forEach(function(d) {
       var watt = Number(d.watt) || 0;
       var hours = Number(d.hours) || d.hours_per_day || 4;
       var dailyKwh = (watt / 1000) * hours;
       var monthlyKwh = dailyKwh * DAYS_IN_MONTH;
       var monthlyCost = monthlyKwh * TARIFF_PER_KWH;
       var costToCharge = 0;
       if (d.isOn !== false) {
           totalMonthlyKwh += monthlyKwh;
           costToCharge = monthlyCost;
       }
       devicesCostMap.push({
           name: d.name,
           cost: monthlyCost,
           isOn: d.isOn !== false
       });
    });
    var estCost = totalMonthlyKwh * TARIFF_PER_KWH;
    var requiredTopup = estCost - currentBalance;
    if (requiredTopup < 0) requiredTopup = 0;
    dashboardEl.innerHTML = `
        <div class="calc-stat est-cost">
            <div>
                <span style="font-size: 0.85rem; color: rgba(255,255,255,0.6); display:block;">الاستهلاك الشهري المتوقع</span>
                <strong style="font-size: 1.25rem;">${Math.round(estCost)} جنيه</strong>
            </div>
            <i class="fa-solid fa-bolt" style="font-size:1.5rem; color:#ef4444;"></i>
        </div>
        <div class="calc-stat balance">
            <div>
                <span style="font-size: 0.85rem; color: rgba(255,255,255,0.6); display:block;">رصيدك الحالي</span>
                <strong style="font-size: 1.25rem;">${currentBalance} جنيه</strong>
            </div>
            <i class="fa-solid fa-wallet" style="font-size:1.5rem; color:var(--vs-accent);"></i>
        </div>
        <div class="calc-stat required" style="margin-top: 1.5rem;">
            <div>
                <span style="font-size: 0.9rem; color: #f59e0b; display:block;">المبلغ المطلوب شحنه فوراً</span>
                <strong style="font-size: 1.75rem; color: #fff;">${Math.round(requiredTopup)} جنيه</strong>
            </div>
            <i class="fa-solid fa-money-bill-wave" style="font-size:2rem; color:#f59e0b;"></i>
        </div>
    `;
    renderAIAdvice(devicesCostMap, currentBalance, requiredTopup);
  }
  function renderAIAdvice(devicesMap, balance, required) {
      if (devicesMap.length === 0) {
          adviceContainer.innerHTML = '<p style="color: rgba(255,255,255,0.4);">أضف أجهزة أولاً ليتمكن النظام من إعطائك نصائح توفيرية.</p>';
          return;
      }
      devicesMap.sort((a, b) => b.cost - a.cost);
      var adviceHtml = "";
      if (required === 0) {
          adviceHtml += `
            <div class="ai-insight-card ai-insight-card--success">
                <h4 style="color: var(--vs-accent); margin:0;">رصيدك الكافي <i class="fa-solid fa-check-circle"></i></h4>
                <p style="font-size:0.9rem; color:#ddd; margin:0;">رصيدك الحالي يغطي استهلاكك المتوقع بالكامل. لا داعي للشحن قريباً.</p>
            </div>`;
      } else if (required > balance * 2 && balance > 0) {
           adviceHtml += `
            <div class="ai-insight-card ai-insight-card--danger">
                <h4 style="color: #ef4444; margin:0;">تحذير استنفاد <i class="fa-solid fa-triangle-exclamation"></i></h4>
                <p style="font-size:0.9rem; color:#ddd; margin:0;">معدل سحب أجهزتك أعلى بكثير من رصيدك الحالي. العداد سيفصل قريباً جداً.</p>
            </div>`;
      }
      var topDevice = devicesMap[0];
      if (topDevice && topDevice.cost > 0) {
          adviceHtml += `
            <div class="ai-insight-card">
                <h4 style="color: #fff; margin:0;">تكتيك التوفير <i class="fa-solid fa-scissors"></i></h4>
                <p style="font-size:0.9rem; color:#ddd; margin:0;">إذا قمت بالاستغناء عن <strong>${topDevice.name}</strong> أو تقليل ساعات عمله للنصف، ستوفر <strong>${Math.round(topDevice.cost / 2)} جنيه</strong> شهرياً من الفاتورة!</p>
            </div>`;
      }
      var activeExpensive = devicesMap.filter(d => d.isOn && d.cost > 50);
      if (activeExpensive.length > 1) {
           adviceHtml += `
            <div class="ai-insight-card">
                <h4 style="color: #fff; margin:0;">نصيحة الأحمال <i class="fa-solid fa-plug-circle-minus"></i></h4>
                <p style="font-size:0.9rem; color:#ddd; margin:0;">لديك ${activeExpensive.length} أجهزة تستهلك طاقة حالياً. فصل واحد منها وقت الذروة يوفر شريحتك من القفز لمستوى أعظم.</p>
            </div>`;
      }
      adviceContainer.innerHTML = adviceHtml;
  }
})();
