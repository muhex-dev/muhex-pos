  function runMuhexSelfTests() {
    var results = [];
    function check(name, cond) {
      results.push({ name: name, ok: !!cond });
    }
    try {
      // 1-8: Calculator parser & security
      check("Calc precedence (2+3*4=14)", evaluateCalcString("2+3*4") === 14);
      check("Calc parens ((2+3)*4=20)", evaluateCalcString("(2+3)*4") === 20);
      check("Calc percent (200+15%=230)", evaluateCalcString("200+15%") === 230);
      check("Calc chained percent (200+15%+10%=253)", evaluateCalcString("200+15%+10%") === 253);
      check("Calc sqrt & nested sqrt (√(√(16))=2)", evaluateCalcString("√(81)+1") === 10 && evaluateCalcString("√(√(16))") === 2);
      check("Calc implicit multiply (2(3)+2√(9)=12)", evaluateCalcString("2(3)+2√(9)") === 12);
      check("Calc rejects div0 with error flag", evaluateCalcString("1/0") === null && State.calc.lastError === "div0");
      check("Calc rejects code injection", evaluateCalcString("window.location") === null);

      // 9-10: PIN hashing & backup stripping
      var hashed = hashPin("1234");
      check("PIN hash non-plaintext & deterministic", /^h_[0-9a-f]+$/.test(hashed) && hashed === hashPin("1234"));
      var origPin = State.settings.pinCode;
      State.settings.pinCode = hashed;
      var exportedSt = getExportableSettings();
      State.settings.pinCode = origPin;
      check("Exportable settings strips PIN", !("pinCode" in exportedSt));

      // 11-15: Isolated synthetic financial, stock reconciliation, Excel XML & CSV tests
      var testTs = Date.UTC(2099, 11, 31, 12, 0, 0);
      var testDate = toDateKey(testTs);
      var nextTs = Date.UTC(2100, 0, 1, 12, 0, 0);
      var nextDate = toDateKey(nextTs);
      var origProds = State.products;
      var origHist = State.history;
      var origExp = State.expenses;
      var origStock = State.dailyStock;
      try {
        State.products = [
          { id: 999901, name: "Test & Soap <A>\u0007", category: "Test", pcPrice: 10, price: 120, pack: 12, unit: "ctn" },
          { id: 999902, name: "=SUM(1,1) Idle", category: "Test", pcPrice: 5, price: 60, pack: 12, unit: "ctn" }
        ];
        State.history = [{
          id: testTs * 1000 + 1,
          shop: "Test Shop",
          grand: 200,
          cash: 120,
          transfer: 50,
          credit: 30,
          payments: [
            { id: 1, type: "Cash", amount: 120, settledDateKey: testDate },
            { id: 2, type: "Transfer", amount: 50, settledDateKey: nextDate }
          ],
          items: [
            { id: 1, key: "999901_csps", name: "Test & Soap <A>", price: 10, pack: 10, pieces: 12, csps: "1.2", qty: 1.2, total: 120 },
            { id: 2, key: "888888_csps", name: "Deleted SKU", price: 20, pack: 6, pieces: 4, csps: "0.4", qty: 0.4, total: 80 }
          ]
        }];
        State.expenses = [{ id: testTs * 1000 + 2, amount: 20, category: "Fuel", desc: "Test" }];
        State.dailyStock = {};
        State.dailyStock[testDate] = { "999901": { yRet: "2", tIss: "0", tRet: "" } };

        var ledger = computeLedgerMetrics(testDate);
        var nextLedger = computeLedgerMetrics(nextDate);
        var matchedSku = ledger.skuList && ledger.skuList.find(function(s) { return s.prodId === 999901; });
        check(
          "Ledger cash/bank/credit/netCash, bankCount & pack snapshot",
          round2(ledger.dayRev) === 200 &&
          round2(ledger.dayCash) === 120 &&
          round2(ledger.dayBank) === 0 &&
          ledger.bankCount === 0 &&
          round2(nextLedger.dayBank) === 50 &&
          nextLedger.bankCount === 1 &&
          round2(ledger.dayCredit) === 30 &&
          round2(ledger.dayCash - ledger.dayExp) === 100 &&
          matchedSku && matchedSku.pack === 10
        );

        var posSold = computePosSoldForStockDate(testDate);
        check(
          "Stock POS reconciliation tracks matched + deleted SKUs",
          posSold.pieces[999901] === 12 && round2(posSold.unmatchedValue) === 80
        );

        var xlsxRes = buildStockExcelXlsx(testDate);
        var isZip = xlsxRes && xlsxRes.bytes && xlsxRes.bytes.length > 100
          && xlsxRes.bytes[0] === 0x50 && xlsxRes.bytes[1] === 0x4b && xlsxRes.bytes[2] === 0x03 && xlsxRes.bytes[3] === 0x04;
        check(
          "Native .xlsx ZIP valid, strips control chars, escapes entities & keeps blank T. Return empty",
          isZip
            && xlsxRes.sheet1Xml.indexOf("Test &amp; Soap &lt;A&gt;") !== -1
            && xlsxRes.sheet1Xml.indexOf("\u0007") === -1
            && xlsxRes.sheet1Xml.indexOf('<c r="H5" s="6"/>') !== -1
        );
        check(
          "Excel Day Summary excludes Idle SKUs from Matched count",
          xlsxRes.sheet2Xml.indexOf('Matched SKUs') !== -1
            && xlsxRes.sheet2Xml.indexOf('<c r="B6" s="10"><v>0</v></c>') !== -1
        );
        var csvOut = buildStockCsvFallback(testDate);
        check(
          "CSV export neutralizes formula injection",
          csvOut.indexOf('"\'=SUM(1,1) Idle"') !== -1
        );

        // 16: Auto-pulled Y. Return consistency on next day (no manual entry yet)
        var prevAuto = State.settings.autoPullYRet;
        try {
          State.settings.autoPullYRet = true;
          State.dailyStock[testDate] = { "999901": { yRet: "2", tIss: "1", tRet: "1.3" } };
          var nextXlsx = buildStockExcelXlsx(nextDate);
          check(
            "Auto-pulled Y. Return flows into next-day Excel export",
            nextXlsx.sheet1Xml.indexOf('<c r="E5" s="6" t="inlineStr"><is><t>1.3</t></is></c>') !== -1
          );
        } finally {
          State.settings.autoPullYRet = prevAuto;
        }

        // 17: Phone extraction ignores TIN/INV/# IDs while keeping real phone numbers
        check(
          "Phone parser extracts real numbers and skips TIN/# IDs",
          extractPhoneFromShop("Abebe Shop 0911 22 33 44") === "0911223344"
            && extractPhoneFromShop("Shop TIN 0012345678") === null
            && extractPhoneFromShop("Shop #123456789") === null
            && extractPhoneFromShop("Shop TIN 0012345678 +251 91 234 5678") === "+251912345678"
        );

        // 18: Ethiopian <-> Gregorian exact conversion & leap-year Pagume 6
        var etToday = dateKeyToEthiopian("2026-12-23");
        var etLeap = dateKeyToEthiopian("2027-09-11");
        check(
          "Ethiopian calendar conversion, Pagume 6 leap year & round-trip",
          etToday && etToday.year === 2019 && etToday.month === 4 && etToday.day === 14
            && etLeap && etLeap.year === 2019 && etLeap.month === 13 && etLeap.day === 6
            && ethiopianToDateKey(2020, 1, 1) === "2027-09-12"
            && ethiopianToDateKey(2019, 4, 29) === "2027-01-07"
        );
      } finally {
        State.products = origProds;
        State.history = origHist;
        State.expenses = origExp;
        State.dailyStock = origStock;
      }
    } catch (err) {
      results.push({ name: "Unexpected error: " + (err && err.message ? err.message : String(err)), ok: false });
    }
    var passed = results.filter(function(r) { return r.ok; }).length;
    var summary = { passed: passed, total: results.length, allPassed: passed === results.length, results: results };
    var lbl = document.getElementById("selfTestResultLbl");
    if (lbl) {
      lbl.innerHTML = summary.allPassed
        ? (uiIcon("check", "ui-ico-xs") + " <span>" + passed + "/" + results.length + " checks passed</span>")
        : (uiIcon("alert", "ui-ico-xs") + " <span>" + passed + "/" + results.length + " passed</span>");
      lbl.style.color = summary.allPassed ? "var(--green)" : "var(--red)";
    }
    return summary;
  }
  window.runMuhexSelfTests = runMuhexSelfTests;

  var btnQuickBk = document.getElementById("btnDashQuickBackup");
  if (btnQuickBk) {
    btnQuickBk.onclick = function() {
      var dl = document.getElementById("btnDownloadFile");
      if (dl) dl.click();
      setTimeout(updateSafetyStatusUI, 120);
    };
  }
  var btnDismissBk = document.getElementById("btnDismissBackupReminder");
  if (btnDismissBk) {
    btnDismissBk.onclick = function() {
      _backupReminderDismissed = true;
      updateSafetyStatusUI();
    };
  }
  var btnSelfTest = document.getElementById("btnRunSelfTest");
  if (btnSelfTest) {
    btnSelfTest.onclick = function() {
      var res = runMuhexSelfTests();
      notify(res.allPassed ? ("Self-Test Passed (" + res.passed + "/" + res.total + ")") : ("Self-Test Failed (" + res.passed + "/" + res.total + ")"));
    };
  }

  var _backSentinelArmed = false;
  function armBackSentinel() {
    if (!window.history || typeof history.pushState !== "function") return;
    try {
      if (!_backSentinelArmed) {
        history.replaceState({ muhexRoot: true }, "");
        history.pushState({ muhexGuard: true }, "");
        _backSentinelArmed = true;
      } else if (!history.state || !history.state.muhexGuard) {
        history.pushState({ muhexGuard: true }, "");
      }
    } catch (e) {}
  }

  // Native Android Activity / Intent-style back handler:
  // Closes topmost sheet/modal/drawer -> pops tab back stack -> returns to Dashboard -> double-back to exit
  function handleAppBackNavigation(fromPopState) {
    // Never bypass active PIN lock overlay
    var pinOv = document.getElementById("pinLockOverlay");
    if (pinOv && pinOv.classList.contains("open")) {
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 1. Built-in numeric keypad
    if (typeof window._muhexIsKeypadOpen === "function" && window._muhexIsKeypadOpen()) {
      if (typeof window._muhexCloseKeypad === "function") window._muhexCloseKeypad(true);
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 2. In-page confirmation modal
    var cModal = document.getElementById("appConfirmModal");
    if (cModal && cModal.classList.contains("open")) {
      closeConfirmModal();
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 2b. Dual-calendar date picker bottom sheet
    if (typeof isDatePickerOpen === "function" && isDatePickerOpen()) {
      closeDatePicker();
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 3. Expanded POS Payment drawer
    if (State.payExpanded) {
      togglePayDrawer(false);
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 4. Expanded POS Order receipt sheet
    if (State.orderExpanded) {
      setOrderExpanded(false);
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 5. Calculator History Tape drawer
    var histDrawer = document.getElementById("oledHistDrawer");
    if (histDrawer && histDrawer.classList.contains("open")) {
      closeOledDrawers();
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 6. Expense quick-add drawer
    var expBox = document.getElementById("expenseFormBox");
    if (expBox && expBox.style.display !== "none") {
      expBox.style.display = "none";
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 7. POS Search / Custom command bar
    var cmdBar = document.getElementById("posCmdBar");
    if (cmdBar && cmdBar.classList.contains("mode-active")) {
      setCmdMode("default");
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 8. Activity Tab Back Stack (pop previous tab, or return to Dashboard before exit)
    var activeEl = document.querySelector(".view.active");
    var curTab = activeEl ? activeEl.id.replace("view-", "") : "dashboard";
    while (_navBackStack.length > 0 && _navBackStack[_navBackStack.length - 1] === curTab) {
      _navBackStack.pop();
    }
    if (_navBackStack.length > 0) {
      var prevTab = _navBackStack[_navBackStack.length - 1];
      switchView(prevTab, true);
      if (fromPopState) armBackSentinel();
      return true;
    }
    if (curTab !== "dashboard") {
      _navBackStack = ["dashboard"];
      switchView("dashboard", true);
      if (fromPopState) armBackSentinel();
      return true;
    }

    // 9. At Dashboard root: require double-back within 2 seconds to exit (standard Android behavior)
    var nowTs = Date.now();
    if (nowTs - _exitBackArmTs < 2000) {
      _exitBackArmTs = 0;
      return false; // Allow browser / Android Activity to exit naturally
    }
    _exitBackArmTs = nowTs;
    if (fromPopState) armBackSentinel();
    notify("Press back again to exit");
    return true;
  }

  window.muhexHandleBack = function() { return handleAppBackNavigation(false); };

  window.addEventListener("popstate", function() {
    handleAppBackNavigation(true);
  });

  // Re-arm on first user gesture for mobile browsers that require interaction before trapping Back
  document.addEventListener("pointerdown", function() {
    if (!_backSentinelArmed || !history.state || !history.state.muhexGuard) {
      armBackSentinel();
    }
  }, { passive: true });

  loadStorage();
  bindEvents();
  render();
  updateCalcUI();
  updateSafetyStatusUI();
  armBackSentinel();
  if (typeof window.drainPendingAndroidSms === "function") {
    window.drainPendingAndroidSms();
  }
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible" && typeof window.drainPendingAndroidSms === "function") {
      window.drainPendingAndroidSms();
    }
  });
  document.addEventListener("pointerdown", function(e) {
    if (isReducedMotion()) return;
    var target = e.target && e.target.closest ? e.target.closest(
      ".btn-main, .btn-quick-cash, .btn-finish-order, .settings-menu-tile, .oled-key, .skp-key, .pin-key, .cat-chip, .btn-toolbar-act, .btn-mini, .hist-seg-btn"
    ) : null;
    if (!target || target.disabled) return;
    var rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    target.classList.add("has-ripple");
    var ripple = document.createElement("span");
    ripple.className = "tap-ripple";
    var size = Math.max(rect.width, rect.height) * 2.1;
    ripple.style.width = size + "px";
    ripple.style.height = size + "px";
    ripple.style.left = (e.clientX - rect.left) + "px";
    ripple.style.top = (e.clientY - rect.top) + "px";
    target.appendChild(ripple);
    var cleanup = function() { if (ripple.parentNode) ripple.parentNode.removeChild(ripple); };
    ripple.addEventListener("animationend", cleanup, { once: true });
    setTimeout(cleanup, 600);
  }, { passive: true });

  setTimeout(syncNavGlowBar, 30);
