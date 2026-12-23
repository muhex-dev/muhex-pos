  function bindSettingsAndModalEvents() {
    document.getElementById("btnConfirmCancel").onclick = closeConfirmModal;
    document.getElementById("appConfirmModal").onclick = function(e) {
      if (e.target === this) closeConfirmModal();
    };
    document.getElementById("btnConfirmOk").onclick = function() {
      var fn = _pendingConfirmFn;
      closeConfirmModal();
      if (fn) fn();
    };
    document.getElementById("btnSettingsThemeToggle").onclick = toggleGlobalTheme;

    document.getElementById("themeSurfaceGrid").onclick = function(e) {
      var btn = e.target.closest("[data-surface]");
      if (!btn) return;
      var surf = btn.getAttribute("data-surface") || "light";
      State.settings.surfaceTheme = surf;
      var isDarkSurf = (surf === "dark" || surf === "amoled");
      applyAppTheme(isDarkSurf);
      safeStorageSet("ul_pos_theme_v11", isDarkSurf ? "dark" : "light");
      saveStorage();
      haptic(8);
      notify("Theme: " + btn.textContent.trim());
    };

    document.getElementById("themeAccentGrid").onclick = function(e) {
      var btn = e.target.closest("[data-accent]");
      if (!btn) return;
      var acc = btn.getAttribute("data-accent") || "blue";
      State.settings.accentTheme = acc;
      applyAppTheme(State.settings.surfaceTheme === "dark" || State.settings.surfaceTheme === "amoled");
      saveStorage();
      haptic(8);
      notify("Accent: " + btn.textContent.trim());
    };

    document.querySelectorAll("[data-jump-tab]").forEach(function(tile) {
      tile.onclick = function() {
        var t = this.getAttribute("data-jump-tab");
        if (t) switchView(t);
      };
    });

    document.getElementById("inpSettingStoreName").oninput = function() {
      State.settings.storeName = (this.value || "").trim() || "Muhex POS";
      var brandEl = document.getElementById("brandTitleText");
      if (brandEl) brandEl.textContent = State.settings.storeName;
      saveStorage();
    };

    document.getElementById("inpSettingCurrency").oninput = function() {
      State.settings.currency = (this.value || "").trim().toUpperCase().slice(0, 6) || "ETB";
      var currEl = document.getElementById("posCurrencyBadge");
      if (currEl) currEl.textContent = State.settings.currency;
      saveStorage();
    };

    document.getElementById("btnSettingsDownloadBackup").onclick = function() {
      document.getElementById("btnDownloadFile").click();
    };

    document.getElementById("btnSettingsCopyBackup").onclick = function() {
      copyTextUniversal(getBackupJson(), function(ok) {
        notify(ok ? "Backup Copied" : "Copy Failed");
      });
    };

    document.getElementById("btnSettingsRestoreBackup").onclick = function() {
      document.getElementById("btnOpenFile").click();
    };

    document.getElementById("inpSettingRepName").oninput = function() {
      State.settings.repName = (this.value || "").trim();
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingReceiptFooter").oninput = function() {
      State.settings.receiptFooter = (this.value || "").trim();
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingDailyTarget").oninput = function() {
      State.settings.dailyTarget = sanitizePositiveNumber(this.value, 2);
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingBankChips").oninput = function() {
      State.settings.bankChips = (this.value || "").trim() || "Telebirr, CBE, Awash, BOA";
      syncDynamicSettingsUI();
      debouncedSaveStorage(300);
    };

    document.getElementById("chkRequireShopDebt").onchange = function() {
      State.settings.requireShopForDebt = !!this.checked;
      saveStorage();
      notify(this.checked ? "Shop Required for Debt" : "Shop Optional for Debt");
    };

    document.getElementById("chkAutoPullYRet").onchange = function() {
      State.settings.autoPullYRet = !!this.checked;
      saveStorage();
      notify(this.checked ? "Auto Y.Return On" : "Auto Y.Return Off");
    };

    document.getElementById("chkSettingHaptics").onchange = function() {
      State.settings.haptics = !!this.checked;
      saveStorage();
      if (this.checked) haptic(12);
      notify(this.checked ? "Haptics On" : "Haptics Off");
    };

    document.getElementById("chkSettingReduceMotion").onchange = function() {
      State.settings.reduceMotion = !!this.checked;
      syncDynamicSettingsUI();
      saveStorage();
      notify(this.checked ? "Animations Reduced" : "Animations On");
    };

    document.getElementById("segDefaultUnit").onclick = function(e) {
      var btn = e.target.closest("[data-du]");
      if (!btn) return;
      State.settings.defaultUnit = btn.getAttribute("data-du") || "ctn";
      saveStorage();
      renderSettingsView();
      notify("Default Unit Updated");
    };

    document.getElementById("segDefaultLayout").onclick = function(e) {
      var btn = e.target.closest("[data-dl]");
      if (!btn) return;
      var nextLay = btn.getAttribute("data-dl") || "grid";
      State.settings.defaultPosLayout = nextLay;
      State.posLayout = nextLay;
      saveStorage();
      renderSettingsView();
      notify("POS Layout: " + (nextLay === "list" ? "List" : "Cards"));
    };

    // PIN Lock controller
    var _pinEntry = "";
    function updatePinDots(isErr) {
      var wrap = document.getElementById("pinDotsWrap");
      var dots = document.querySelectorAll("#pinDotsWrap .pin-dot");
      dots.forEach(function(d, idx) {
        d.classList.toggle("filled", idx < _pinEntry.length);
        d.classList.toggle("is-err", !!isErr);
      });
      if (isErr && wrap) triggerPulseClass(wrap, "pin-shake");
    }
    function openPinLock() {
      if (!hasActivePin()) return;
      _pinEntry = "";
      updatePinDots(false);
      var tEl = document.getElementById("pinLockTitle");
      if (tEl) tEl.textContent = (State.settings.storeName || "Muhex POS") + " Locked";
      var ov = document.getElementById("pinLockOverlay");
      if (ov) ov.classList.add("open");
    }

    document.getElementById("pinPadGrid").onclick = function(e) {
      var kBtn = e.target.closest("[data-pk]");
      if (!kBtn) return;
      var k = kBtn.getAttribute("data-pk");
      haptic(8);
      if (k === "C") {
        _pinEntry = "";
        updatePinDots(false);
      } else if (k === "B") {
        _pinEntry = _pinEntry.slice(0, -1);
        updatePinDots(false);
      } else if (/^\d$/.test(k) && _pinEntry.length < 4) {
        _pinEntry += k;
        updatePinDots(false);
        if (_pinEntry.length === 4) {
          if (verifyPinMatch(_pinEntry)) {
            document.getElementById("pinLockOverlay").classList.remove("open");
            _pinEntry = "";
            notify("Unlocked");
          } else {
            updatePinDots(true);
            setTimeout(function() {
              _pinEntry = "";
              updatePinDots(false);
            }, 420);
          }
        }
      }
    };

    document.getElementById("btnSavePin").onclick = function() {
      var inp = document.getElementById("inpSettingPin");
      var val = String(inp.value || "").replace(/[^0-9]/g, "");
      if (val.length !== 4) return notify("Enter 4 Digits");
      State.settings.pinCode = hashPin(val);
      inp.value = "";
      saveStorage();
      renderSettingsView();
      notify("PIN Enabled");
    };

    document.getElementById("btnLockNow").onclick = openPinLock;

    document.getElementById("btnClearPin").onclick = function() {
      requireConfirmation(this, "Remove PIN?", function() {
        State.settings.pinCode = "";
        saveStorage();
        renderSettingsView();
        notify("PIN Removed");
      });
    };

    document.getElementById("btnResetSettings").onclick = function() {
      requireConfirmation(this, "Reset?", function() {
        State.settings = {
          storeName: "Muhex POS",
          currency: "ETB",
          repName: "",
          receiptFooter: "",
          defaultUnit: "ctn",
          defaultPosLayout: "grid",
          dailyTarget: 0,
          requireShopForDebt: true,
          autoPullYRet: true,
          bankChips: "Telebirr, CBE, Awash, BOA",
          haptics: true,
          reduceMotion: false,
          pinCode: "",
          surfaceTheme: "light",
          accentTheme: "blue",
          calendarMode: "gc"
        };
        applyAppTheme(false);
        State.posLayout = "grid";
        saveStorage();
        render();
        notify("Settings Reset");
      });
    };

    if (hasActivePin()) {
      openPinLock();
    }

    document.getElementById("btnCopyDevEmail").onclick = function() {
      copyTextUniversal("Muhex07@gmail.com", function() { notify("Email Copied"); });
    };

    document.getElementById("btnCopyDevPhone").onclick = function() {
      copyTextUniversal("+251 90 956 5685", function() { notify("Phone Copied"); });
    };

    // Strict input guards against negative numbers and multiple decimals
    ["expAmt", "cusPrice", "cusQty", "inpUniQty", "payAmountInput", "skuPrice", "skuPack", "inpSettingDailyTarget"].forEach(function(id) {
      enforceSingleDecimalInput(document.getElementById(id), false);
    });

  }

