  function syncDynamicSettingsUI() {
    document.body.classList.toggle("reduce-motion", !!State.settings.reduceMotion);

    var chipsWrap = document.getElementById("bankQuickChips");
    if (chipsWrap) {
      var rawChips = String(State.settings.bankChips || "Telebirr, CBE, Awash, BOA");
      if (chipsWrap.getAttribute("data-sig") !== rawChips) {
        var list = rawChips.split(",").map(function(x) { return x.trim(); }).filter(Boolean);
        if (list.length === 0) list = ["Telebirr", "CBE", "Awash", "BOA"];
        chipsWrap.innerHTML = list.map(function(bk) {
          return '<span class="cat-chip" data-bk="' + escHtml(bk) + '" style="height:24px; padding:0 8px; font-size:10.5px; border-color:var(--border-subtle);">' + escHtml(bk) + '</span>';
        }).join("");
        chipsWrap.setAttribute("data-sig", rawChips);
      }
    }
  }

  function renderSettingsView() {
    syncDynamicSettingsUI();
    var stNameInp = document.getElementById("inpSettingStoreName");
    var repInp = document.getElementById("inpSettingRepName");
    var currInp = document.getElementById("inpSettingCurrency");
    var footInp = document.getElementById("inpSettingReceiptFooter");
    var tgtInp = document.getElementById("inpSettingDailyTarget");
    var bkInp = document.getElementById("inpSettingBankChips");
    var chkDebt = document.getElementById("chkRequireShopDebt");
    var chkYRet = document.getElementById("chkAutoPullYRet");
    var chkHap = document.getElementById("chkSettingHaptics");
    var chkRed = document.getElementById("chkSettingReduceMotion");
    var modeLbl = document.getElementById("lblThemeModeStatus");
    var dataSum = document.getElementById("lblSettingsDataSummary");

    if (stNameInp && document.activeElement !== stNameInp) stNameInp.value = State.settings.storeName || "Muhex POS";
    if (repInp && document.activeElement !== repInp) repInp.value = State.settings.repName || "";
    if (currInp && document.activeElement !== currInp) currInp.value = State.settings.currency || "ETB";
    if (footInp && document.activeElement !== footInp) footInp.value = State.settings.receiptFooter || "";
    if (tgtInp && document.activeElement !== tgtInp) tgtInp.value = State.settings.dailyTarget || 0;
    if (bkInp && document.activeElement !== bkInp) bkInp.value = State.settings.bankChips || "Telebirr, CBE, Awash, BOA";

    if (chkDebt) chkDebt.checked = State.settings.requireShopForDebt !== false;
    if (chkYRet) chkYRet.checked = State.settings.autoPullYRet !== false;
    if (chkHap) chkHap.checked = State.settings.haptics !== false;
    if (chkRed) chkRed.checked = !!State.settings.reduceMotion;

    document.querySelectorAll("#segDefaultUnit .setting-seg-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-du") === (State.settings.defaultUnit || "ctn"));
    });
    document.querySelectorAll("#segDefaultLayout .setting-seg-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-dl") === (State.settings.defaultPosLayout || "grid"));
    });

    var hasPin = hasActivePin();
    var pinLbl = document.getElementById("lblPinStatus");
    var lockBtn = document.getElementById("btnLockNow");
    var clearPinBtn = document.getElementById("btnClearPin");
    if (pinLbl) pinLbl.textContent = hasPin ? "Active (4-digit PIN set)" : "Not set";
    if (lockBtn) lockBtn.style.display = hasPin ? "inline-flex" : "none";
    if (clearPinBtn) clearPinBtn.style.display = hasPin ? "inline-flex" : "none";

    applyAppTheme(State.settings.surfaceTheme === "dark" || State.settings.surfaceTheme === "amoled");
    if (dataSum) {
      var noteCount = 0;
      Object.keys(State.dailyNotes || {}).forEach(function(dk) { noteCount += (State.dailyNotes[dk] || []).length; });
      dataSum.textContent = State.products.length + " SKUs • " + State.history.length + " Orders • " + noteCount + " Notes";
    }
    var kb = getStorageUsageKb();
    var pct = Math.min(100, Math.max(2, Math.round((kb / 5000) * 100)));
    var kbEl = document.getElementById("lblSettingsStorageKb");
    var pctEl = document.getElementById("lblSettingsStoragePct");
    var fillEl = document.getElementById("settingsStorageFill");
    if (kbEl) kbEl.textContent = kb + " KB";
    if (pctEl) {
      pctEl.textContent = Math.round((kb / 5000) * 100) + "% used";
      pctEl.style.color = kb > 3500 ? "var(--warn)" : "var(--green)";
    }
    if (fillEl) fillEl.style.width = pct + "%";
  }

  function render() {
    var activeViewId = (document.querySelector(".view.active") || {}).id || "view-dashboard";
    syncFabState();

    var brandEl = document.getElementById("brandTitleText");
    if (brandEl) brandEl.textContent = (State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex POS";
    var currEl = document.getElementById("posCurrencyBadge");
    if (currEl) currEl.textContent = (State.settings && State.settings.currency) ? State.settings.currency : "ETB";
    syncDynamicSettingsUI();

    try {
      if (activeViewId === "view-dashboard") {
        var dashDate = syncDateSelectors();
        renderDashboardView(computeLedgerMetrics(dashDate), dashDate);
      } else if (activeViewId === "view-history") {
        var histDate = syncDateSelectors();
        renderHistoryView(computeLedgerMetrics(histDate));
      } else if (activeViewId === "view-stock") {
        var stockDate = syncDateSelectors();
        renderStockView(stockDate);
      } else if (activeViewId === "view-pos") {
        var editIdVal = document.getElementById("editOrderId").value;
        var editBanner = document.getElementById("editModeBanner");
        if (editBanner) {
          editBanner.classList.toggle("active", !!editIdVal);
          var editTxt = document.getElementById("editModeBannerText");
          if (editTxt && editIdVal) {
            var eRec = State.history.find(function(h) { return String(h.id) === String(editIdVal); });
            editTxt.innerHTML = uiIcon("edit", "ui-ico-sm") + "<span>" + escHtml(eRec ? ("Editing: " + eRec.shop) : "Editing Order") + "</span>";
          }
        }
        updateShopAndCategorySuggestions();
        renderPosView(calcOrderTotals());
      } else if (activeViewId === "view-products") {
        updateShopAndCategorySuggestions();
        renderCatalogView();
      } else if (activeViewId === "view-settings") {
        renderSettingsView();
      }
    } catch (renderErr) {
      notify("Render Error — Data Safe");
    }
  }

