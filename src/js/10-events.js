  function bindEvents() {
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
          accentTheme: "blue"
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

    document.getElementById("bottomNav").onclick = function(e) {
      var btn = e.target.closest(".nav-btn");
      if (!btn) return;
      var tab = btn.getAttribute("data-tab");
      if (!tab) return;
      var activeView = document.getElementById("view-" + tab);
      if (activeView && activeView.classList.contains("active")) {
        playIconAnim(btn, 650);
        activeView.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      switchView(tab);
    };

    document.getElementById("btnCenterAction").onclick = function() { switchView("pos"); };
    document.getElementById("btnDashGoCreditHist").onclick = function() { State.histFilter = "credit"; switchView("history"); };
    document.getElementById("cardStatCash").onclick = function() { State.histFilter = "paid"; switchView("history"); };
    document.getElementById("cardStatBank").onclick = function() { State.histFilter = "bank"; switchView("history"); };
    document.getElementById("cardStatDebt").onclick = function() { State.histFilter = "credit"; switchView("history"); };
    document.getElementById("cardStatExp").onclick = function() { State.histFilter = "expenses"; switchView("history"); };

    document.getElementById("dashDebtShopsList").onclick = function(e) {
      if (e.target.closest(".shop-call-btn")) return;
      var row = e.target.closest("[data-shop]");
      if (!row) return;
      State.histFilter = "credit";
      document.getElementById("inpHistSearch").value = row.getAttribute("data-shop") || "";
      switchView("history");
    };

    document.getElementById("btnCopyDailyReport").onclick = function() {
      var activeDate = syncDateSelectors();
      var m = computeLedgerMetrics(activeDate);
      var dateTitle = activeDate === "all" ? "All Dates" : formatDateKeyLabel(activeDate);
      var storeTitle = ((State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex POS").toUpperCase();
      var currTitle = (State.settings && State.settings.currency) ? State.settings.currency : "ETB";
      var repTag = (State.settings && State.settings.repName) ? (" • " + State.settings.repName) : "";
      var lines = [
        storeTitle + " (" + dateTitle + ")" + repTag,
        "Orders: " + m.orderCount + " | Revenue: " + currTitle + " " + fmt(m.dayRev),
        "Cash: " + fmt(m.dayCash) + " | Bank: " + fmt(m.dayBank) + " | Debt: " + fmt(m.dayCredit),
        "Expenses: " + fmt(m.dayExp) + " | Net Cash: " + currTitle + " " + fmt(round2(m.dayCash - m.dayExp))
      ];
      if (m.skuList.length > 0) {
        lines.push("--- Top Products ---");
        m.skuList.slice(0, 5).forEach(function(s) {
          var qLbl = s.isCus ? ("×" + fmt0(s.qty)) : (piecesToCtnPcInput(s.pcs, s.pack) + " cs.ps");
          lines.push("• " + s.name + ": " + qLbl + " (" + fmt(s.rev) + ")");
        });
      }
      if (activeDate === "all") {
        var noteDates = Object.keys(State.dailyNotes || {}).sort().reverse();
        var allNoteLines = [];
        noteDates.forEach(function(dk) {
          (State.dailyNotes[dk] || []).forEach(function(n) {
            allNoteLines.push((n.done ? "[✓] " : "• ") + "[" + formatDateKeyLabel(dk) + "] " + n.text);
          });
        });
        if (allNoteLines.length > 0) {
          lines.push("--- Notes ---");
          lines = lines.concat(allNoteLines);
        }
      } else {
        var dayNotes = State.dailyNotes[activeDate] || [];
        if (dayNotes.length > 0) {
          lines.push("--- Notes ---");
          dayNotes.forEach(function(n) {
            var meta = [];
            if (n.urgent) meta.push("URGENT");
            if (n.tag && n.tag !== "Note") meta.push(n.tag);
            if (n.dueTime) meta.push(n.dueTime);
            lines.push((n.done ? "[✓] " : "• ") + (meta.length ? "[" + meta.join(" • ") + "] " : "") + n.text);
          });
        }
      }
      copyTextUniversal(lines.join("\n"), function() { notify("Report Copied"); });
    };

    document.getElementById("btnHistNewExp").onclick = function() {
      switchView("dashboard");
      document.getElementById("expenseFormBox").style.display = "block";
      document.getElementById("expAmt").focus();
    };

    document.getElementById("btnClearHistSearch").onclick = function() {
      document.getElementById("inpHistSearch").value = "";
      render();
    };

    document.getElementById("categoryChips").onclick = function(e) {
      var chip = e.target.closest(".cat-chip");
      if (!chip) return;
      var nextCat = chip.getAttribute("data-cat") || "all";
      var prevCat = State.activeCategory || "all";
      document.querySelectorAll("#categoryChips .cat-chip").forEach(function(c) {
        c.classList.toggle("active", c === chip);
      });
      State.activeCategory = nextCat;
      if (chip.scrollIntoView) {
        try { chip.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" }); } catch (err) {}
      }
      setOrderExpanded(false);
      render();
      if (nextCat.toLowerCase() !== prevCat.toLowerCase() && !isReducedMotion()) {
        triggerPulseClass(document.getElementById("posGrid"), "pos-filter-in");
      }
    };

    document.getElementById("btnOpenSearch").onclick = function() { setOrderExpanded(false); setCmdMode("search"); };
    document.getElementById("btnCloseSearch").onclick = function() { setCmdMode("default"); };
    document.getElementById("btnOpenCustom").onclick = function() { setCmdMode("custom"); };
    document.getElementById("btnCloseCustom").onclick = function() { setCmdMode("default"); };
    document.getElementById("btnTogglePayDrawer").onclick = function(e) {
      if (e.target.closest("#btnQuickCashSave")) return;
      togglePayDrawer();
    };
    document.getElementById("payBackdrop").onclick = function() { togglePayDrawer(false); };

    var inpShopEl = document.getElementById("inpShop");
    inpShopEl.onfocus = function() { renderShopSuggestChips(true); };
    inpShopEl.oninput = function() {
      saveDraftStorage();
      renderShopSuggestChips(true);
    };
    inpShopEl.onblur = function() {
      setTimeout(function() { renderShopSuggestChips(false); }, 120);
    };
    document.getElementById("inpBankRef").oninput = saveDraftStorage;

    document.getElementById("btnCancelEditOrder").onclick = function() {
      requireConfirmation(this, "Cancel?", function() {
        clearOrderState();
        render();
        notify("Cancelled");
      });
    };

    document.getElementById("btnQuickCashSave").onclick = function(e) {
      e.stopPropagation();
      if (State.cart.length === 0) return notify("Empty Cart");
      var t = calcOrderTotals();
      if (t.grand <= 0) return notify("Invalid Total");
      var editId = document.getElementById("editOrderId").value;
      var hasSplitPays = State.currentPayments.length > 0;
      var executeQuickCash = function() {
        var shop = document.getElementById("inpShop").value.trim() || "Walk-in";
        var now = new Date();
        var existingRec = editId ? State.history.find(function(h) { return String(h.id) === String(editId); }) : null;
        var rec = {
          id: existingRec ? existingRec.id : generateUid(),
          shop: shop,
          date: existingRec ? existingRec.date : formatShortDate(now, true),
          items: JSON.parse(JSON.stringify(State.cart)),
          payments: [{ id: generateUid(), type: "Cash", amount: t.grand }],
          grand: t.grand,
          cash: t.grand,
          transfer: 0,
          credit: 0,
          bankRef: ""
        };
        if (_isSavingOrder) return;
        _isSavingOrder = true;
        try {
          if (existingRec) State.history = State.history.map(function(h) { return h.id === rec.id ? rec : h; });
          else {
            State.history.unshift(rec);
            State.selectedDateKey = "today";
            State.histFilter = "all";
            var hs = document.getElementById("inpHistSearch");
            if (hs) hs.value = "";
          }
          clearOrderState();
          saveStorage();
          fireSuccessBurst();
          switchView("history");
          notify("Saved");
        } finally {
          setTimeout(function() { _isSavingOrder = false; }, 300);
        }
      };
      if (editId || hasSplitPays) {
        requireConfirmation(this, "All Cash?", executeQuickCash);
      } else {
        executeQuickCash();
      }
    };

    document.getElementById("expQuickCats").onclick = function(e) {
      var pill = e.target.closest(".exp-cat-pill");
      if (!pill) return;
      document.querySelectorAll("#expQuickCats .exp-cat-pill").forEach(function(p) { p.classList.remove("active"); });
      pill.classList.add("active");
      document.getElementById("expCategory").value = pill.getAttribute("data-ecat");
    };

    document.getElementById("btnToggleExpForm").onclick = function() {
      var box = document.getElementById("expenseFormBox");
      box.style.display = box.style.display === "none" ? "block" : "none";
      if (box.style.display === "block") document.getElementById("expAmt").focus();
    };

    document.getElementById("btnAddExp").onclick = function() {
      var cat = document.getElementById("expCategory").value;
      var desc = document.getElementById("expDesc").value.trim();
      var amt = sanitizePositiveNumber(document.getElementById("expAmt").value, 2);
      if (amt <= 0) return notify("Enter Amount");
      State.expenses.unshift({ id: generateUid(), category: cat, desc: desc, amount: amt, date: formatShortDate(new Date(), true) });
      State.selectedDateKey = "today";
      document.getElementById("expDesc").value = "";
      document.getElementById("expAmt").value = "";
      document.getElementById("expenseFormBox").style.display = "none";
      saveStorage();
      render();
      notify("Saved");
    };

    document.getElementById("btnAddCashPay").onclick = function() { haptic(8); addPayment("Cash"); };
    document.getElementById("btnAddTransPay").onclick = function() { haptic(8); addPayment("Transfer"); };


    document.getElementById("bankQuickChips").onclick = function(e) {
      var chip = e.target.closest("[data-bk]");
      if (!chip) return;
      var inp = document.getElementById("inpBankRef");
      var bk = chip.getAttribute("data-bk");
      inp.value = inp.value ? inp.value + " / " + bk : bk;
      saveDraftStorage();
    };

    document.getElementById("histFilterBar").onclick = function(e) {
      var btn = e.target.closest(".hist-seg-btn");
      if (!btn) return;
      State.histFilter = btn.getAttribute("data-hf");
      State.histPageLimit = 40;
      render();
    };

    function syncNoteComposerUI() {
      var pinBtn = document.getElementById("btnNotePin");
      if (pinBtn) pinBtn.classList.toggle("active", !!State.noteDraft.pinned);
    }

    document.getElementById("btnNotePin").onclick = function() {
      State.noteDraft.pinned = !State.noteDraft.pinned;
      syncNoteComposerUI();
    };

    document.getElementById("noteFilterTabs").onclick = function(e) {
      var btn = e.target.closest("[data-nf]");
      if (!btn) return;
      State.noteFilter = btn.getAttribute("data-nf") || "all";
      render();
    };

    document.getElementById("btnClearDoneNotes").onclick = function() {
      requireConfirmation(this, "Clear?", function() {
        var activeDate = syncDateSelectors();
        if (activeDate === "all") {
          Object.keys(State.dailyNotes || {}).forEach(function(dk) {
            State.dailyNotes[dk] = (State.dailyNotes[dk] || []).filter(function(n) { return !n.done; });
            if (State.dailyNotes[dk].length === 0) delete State.dailyNotes[dk];
          });
        } else if (State.dailyNotes[activeDate]) {
          State.dailyNotes[activeDate] = State.dailyNotes[activeDate].filter(function(n) { return !n.done; });
          if (State.dailyNotes[activeDate].length === 0) delete State.dailyNotes[activeDate];
        }
        saveStorage();
        render();
        notify("Cleared Done");
      });
    };

    function addDailyNoteHandler() {
      var inp = document.getElementById("inpDailyNote");
      var txt = (inp.value || "").trim();
      if (!txt) return notify("Write a note");
      var activeDate = syncDateSelectors();
      var targetKey = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
      if (!State.dailyNotes[targetKey]) State.dailyNotes[targetKey] = [];
      State.dailyNotes[targetKey].unshift({
        id: generateUid(),
        text: txt,
        done: false,
        tag: "Note",
        urgent: false,
        pinned: !!State.noteDraft.pinned,
        dueTime: "",
        ts: Date.now()
      });
      inp.value = "";
      State.noteDraft = { tag: "Note", urgent: false, pinned: false };
      syncNoteComposerUI();
      saveStorage();
      render();
      notify("Note Saved");
    }

    document.getElementById("btnAddDailyNote").onclick = addDailyNoteHandler;
    document.getElementById("inpDailyNote").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        addDailyNoteHandler();
      }
    });

    document.getElementById("btnToggleTopProducts").onclick = function() {
      State.dashShowAllProducts = !State.dashShowAllProducts;
      render();
    };

    document.getElementById("stockFilterBar").onclick = function(e) {
      var btn = e.target.closest(".hist-seg-btn");
      if (!btn) return;
      State.stockFilter = btn.getAttribute("data-sf") || "all";
      render();
    };

    document.getElementById("btnClearStockSearch").onclick = function() {
      document.getElementById("inpStockSearch").value = "";
      render();
    };

    document.getElementById("btnClearCatalogSearch").onclick = function() {
      document.getElementById("inpCatalogSearch").value = "";
      render();
    };

    document.querySelectorAll(".btn-jump-col").forEach(function(btn) {
      btn.onclick = function() {
        var fk = this.getAttribute("data-jump-field");
        var firstInp = document.querySelector('#stockSkuList input[data-stock-field="' + fk + '"]');
        if (firstInp) {
          firstInp.focus();
          firstInp.select();
          var card = firstInp.closest(".stock-sku-card");
          if (card && card.scrollIntoView) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
        } else {
          notify("No items shown");
        }
      };
    });

    document.getElementById("btnAddShortsToCart").onclick = function() {
      var editId = document.getElementById("editOrderId").value;
      if (editId) return notify("Finish Order Edit First");

      var activeDate = syncDateSelectors();
      var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
      var dayMap = State.dailyStock[stockDate] || {};
      var posSoldPieces = computePosSoldForStockDate(stockDate).pieces;

      var shortItems = [];
      State.products.forEach(function(p) {
        if (p.hidden) return;
        var pk = Math.max(1, p.pack || 1);
        var entry = dayMap[p.id];
        if (!entry) return;
        if (entry.tRet === undefined || entry.tRet === null || String(entry.tRet).trim() === "") return;
        var begPcs = parseCtnPcToPieces(entry.yRet, pk) + parseCtnPcToPieces(entry.tIss, pk);
        var tRetPcs = parseCtnPcToPieces(entry.tRet, pk);
        var stockSoldPcs = begPcs - tRetPcs;
        var posPcs = posSoldPieces[p.id] || 0;
        var diffPcs = posPcs - stockSoldPcs;
        if (stockSoldPcs > 0 && diffPcs < 0) {
          var shortPcs = Math.abs(diffPcs);
          var existingCart = findProductCartItem(p);
          var existingPcs = existingCart ? getCartItemPieces(existingCart, p) : 0;
          shortItems.push({ prod: p, shortPcs: shortPcs, existingPcs: existingPcs });
        }
      });

      if (shortItems.length === 0) return notify("No Short Items");

      var pendingItems = shortItems.filter(function(x) { return x.existingPcs < x.shortPcs; });
      if (pendingItems.length === 0) {
        switchView("pos");
        return notify("Already in Cart");
      }

      requireConfirmation(this, "Add " + pendingItems.length + "?", function() {
        var addedCount = 0;
        pendingItems.forEach(function(item) {
          var p = item.prod;
          var pk = Math.max(1, p.pack || 1);
          var pcRate = getPiecePrice(p);
          var key = getProductCartKey(p);
          var targetPcs = item.shortPcs;
          var cspsStr = piecesToCtnPcInput(targetPcs, pk);
          var totalVal = round2(targetPcs * pcRate);
          var existingIdx = -1;
          State.cart.forEach(function(c, idx) {
            if (c.key === key || String(c.key || "").indexOf(String(p.id) + "_") === 0) existingIdx = idx;
          });
          if (existingIdx !== -1) {
            var existing = State.cart[existingIdx];
            existing.key = key;
            existing.name = p.name;
            existing.price = pcRate;
            existing.pack = pk;
            existing.pieces = targetPcs;
            existing.csps = cspsStr;
            existing.qty = parseFloat(cspsStr) || 0;
            existing.total = totalVal;
          } else {
            State.cart.unshift({
              id: generateUid(),
              key: key,
              name: p.name,
              price: pcRate,
              pack: pk,
              pieces: targetPcs,
              csps: cspsStr,
              qty: parseFloat(cspsStr) || 0,
              total: totalVal
            });
          }
          State.activeProdId = p.id;
          State.activeCartKey = key;
          addedCount++;
        });
        saveDraftStorage();
        switchView("pos");
        notify("Added " + addedCount + (addedCount === 1 ? " Short Item" : " Short Items"));
      });
    };

    document.getElementById("btnResetDayStock").onclick = function() {
      requireConfirmation(this, "Reset?", function() {
        saveSafetySnapshot("Reset Day Stock");
        var activeDate = syncDateSelectors();
        var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
        State.dailyStock[stockDate] = {};
        saveStorage();
        render();
        notify("Day Stock Reset");
      });
    };

    function debounceRender(delayMs) {
      var timer = null;
      return function() {
        clearTimeout(timer);
        timer = setTimeout(render, delayMs);
      };
    }
    var debouncedRender = debounceRender(120);
    document.getElementById("inpFilter").oninput = debouncedRender;
    document.getElementById("inpHistSearch").oninput = debouncedRender;
    document.getElementById("inpCatalogSearch").oninput = debouncedRender;
    document.getElementById("inpStockSearch").oninput = debouncedRender;

    document.getElementById("btnUniM5").onclick = function() { adjustActiveTarget(-5); };
    document.getElementById("btnUniMinus").onclick = function() { adjustActiveTarget(-1); };
    document.getElementById("btnUniPlus").onclick = function() { adjustActiveTarget(1); };
    document.getElementById("btnUniP5").onclick = function() { adjustActiveTarget(5); };

    document.getElementById("inpUniQty").onclick = function() { this.select(); };
    document.getElementById("inpUniQty").onchange = function() {
      var target = getActiveTarget();
      if (!target) return;
      if (target.mode === "product" && target.prod) {
        var pk = Math.max(1, target.prod.pack || 1);
        var pcs = parseCtnPcToPieces(this.value, pk);
        setCartItemPieces(target.prod, pcs);
      } else {
        var val = sanitizePositiveNumber(this.value, 4);
        if (val <= 0) {
          if (target.cartItem) State.cart = State.cart.filter(function(c) { return c.key !== target.cartItem.key; });
        } else if (target.cartItem) {
          target.cartItem.qty = val;
          target.cartItem.total = round2(val * target.cartItem.price);
        }
        saveDraftStorage();
        render();
      }
    };

    document.getElementById("btnUniUnitCycle").onclick = function() {
      var target = getActiveTarget();
      if (!target || target.mode !== "product" || !target.prod) return;
      var p = target.prod;
      var cur = p.unit || "ctn";
      p.unit = (cur === "ctn") ? "pc" : (cur === "pc" ? "doz" : "ctn");
      State.activeCartKey = getProductCartKey(p);
      saveStorage();
      render();
    };

    document.getElementById("uniUnitSeg").onclick = function(e) {
      var btn = e.target.closest(".uni-seg-btn");
      if (!btn) return;
      var target = getActiveTarget();
      if (!target || target.mode !== "product" || !target.prod) return;
      var nextUnit = btn.getAttribute("data-unit");
      if (nextUnit !== "ctn" && nextUnit !== "pc" && nextUnit !== "doz") return;
      target.prod.unit = nextUnit;
      State.activeCartKey = getProductCartKey(target.prod);
      saveStorage();
      render();
    };

    document.getElementById("posLayoutToggle").onclick = function() {
      State.posLayout = (State.posLayout === "list") ? "grid" : "list";
      render();
    };

    document.getElementById("btnUniZero").onclick = function() {
      var target = getActiveTarget();
      if (!target) return;
      if (target.mode === "product" && target.prod) {
        setCartItemPieces(target.prod, 0);
      } else if (target.cartItem) {
        State.cart = State.cart.filter(function(c) { return c.key !== target.cartItem.key; });
        State.activeCartKey = null;
        saveDraftStorage();
        render();
      }
    };

    document.getElementById("btnPullYesterdayRet").onclick = function() {
      var activeDate = syncDateSelectors();
      var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
      var prevDateKey = findPreviousStockDateKey(stockDate);
      if (!prevDateKey || !State.dailyStock[prevDateKey]) return notify("No Prior Stock");
      saveSafetySnapshot("Pull Y.Ret");
      if (!State.dailyStock[stockDate]) State.dailyStock[stockDate] = {};
      State.products.forEach(function(p) {
        if (p.hidden) return;
        var pk = Math.max(1, p.pack || 1);
        var prevEntry = State.dailyStock[prevDateKey][p.id];
        var prevPcs = prevEntry ? parseCtnPcToPieces(prevEntry.tRet, pk) : 0;
        var formattedPrev = piecesToCtnPcInput(prevPcs, pk);
        if (!State.dailyStock[stockDate][p.id]) State.dailyStock[stockDate][p.id] = { yRet: formattedPrev, tIss: "0", tRet: "" };
        else State.dailyStock[stockDate][p.id].yRet = formattedPrev;
      });
      saveStorage();
      render();
      notify("Pulled " + formatDateKeyLabel(prevDateKey));
    };

    document.getElementById("btnAutoFillTodayRet").onclick = function() {
      requireConfirmation(this, "Calc?", function() {
        var activeDate = syncDateSelectors();
        var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
        var prevDateKey = findPreviousStockDateKey(stockDate);
        saveSafetySnapshot("Auto-Fill T.Ret");
        if (!State.dailyStock[stockDate]) State.dailyStock[stockDate] = {};
        var dayMap = State.dailyStock[stockDate];

        var posSoldPieces = computePosSoldForStockDate(stockDate).pieces;

        State.products.forEach(function(p) {
          if (p.hidden) return;
          var pk = Math.max(1, p.pack || 1);
          if (!dayMap[p.id]) dayMap[p.id] = { yRet: getAutoYRetForProduct(p, prevDateKey), tIss: "0", tRet: "0" };
          var openPcs = parseCtnPcToPieces(dayMap[p.id].yRet, pk) + parseCtnPcToPieces(dayMap[p.id].tIss, pk);
          var soldPcs = posSoldPieces[p.id] || 0;
          var remPcs = Math.max(0, openPcs - soldPcs);
          dayMap[p.id].tRet = piecesToCtnPcInput(remPcs, pk);
        });
        saveStorage();
        render();
        notify("Updated");
      });
    };

    document.getElementById("btnExportStockExcel").onclick = function() {
      var activeDate = syncDateSelectors();
      var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
      var safeStore = ((State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex_POS").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Muhex_POS";
      try {
        var xlsxObj = buildStockExcelXlsx(stockDate);
        var fileName = safeStore + "_Stock_Report_" + stockDate + ".xlsx";
        if (window.AndroidBridge && typeof window.AndroidBridge.saveFileBase64 === "function") {
          var binStr = "";
          for (var bi = 0; bi < xlsxObj.bytes.length; bi++) binStr += String.fromCharCode(xlsxObj.bytes[bi]);
          window.AndroidBridge.saveFileBase64(fileName, btoa(binStr));
          notify("Excel (.xlsx) Saved");
          return;
        }
        if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === "function") {
          var csvName = safeStore + "_Stock_Report_" + stockDate + ".csv";
          window.AndroidBridge.saveFile(csvName, buildStockCsvFallback(stockDate));
          notify("Stock CSV Saved");
          return;
        }
        var blob = new Blob([xlsxObj.bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
        fireSuccessBurst("Excel Ready"); notify("Excel (.xlsx) Downloaded");
      } catch (e) {
        document.getElementById("btnCopyStockReport").click();
      }
    };

    document.getElementById("btnCopyStockReport").onclick = function() {
      var activeDate = syncDateSelectors();
      var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
      var prevDateKey = findPreviousStockDateKey(stockDate);
      var posSoldMap = computePosSoldForStockDate(stockDate).pieces;
      var lines = ["STOCK REPORT (" + formatDateKeyLabel(stockDate) + ")"];
      State.products.forEach(function(p) {
        if (p.hidden) return;
        var pk = Math.max(1, p.pack || 1);
        var e = getEffectiveStockEntry(stockDate, p, prevDateKey);
        var hasTR = (e.tRet !== undefined && e.tRet !== null && String(e.tRet).trim() !== "");
        var yPcs = parseCtnPcToPieces(e.yRet, pk);
        var iPcs = parseCtnPcToPieces(e.tIss, pk);
        var rPcs = hasTR ? parseCtnPcToPieces(e.tRet, pk) : 0;
        var begPcs = yPcs + iPcs;
        var posPcs = posSoldMap[p.id] || 0;
        if (begPcs > 0 || (hasTR && rPcs > 0) || posPcs > 0) {
          if (!hasTR) {
            lines.push("• " + p.name + ": Beg " + piecesToCtnPcInput(begPcs, pk) + " | T.Ret Pending | POS " + piecesToCtnPcInput(posPcs, pk));
          } else {
            var soldPcs = begPcs - rPcs;
            if (soldPcs < 0) {
              lines.push("• " + p.name + ": Beg " + piecesToCtnPcInput(begPcs, pk) + " | T.Ret " + piecesToCtnPcInput(rPcs, pk) + " | Check T.Iss | POS " + piecesToCtnPcInput(posPcs, pk));
            } else {
              var diffPcs = posPcs - soldPcs;
              lines.push("• " + p.name + ": Beg " + piecesToCtnPcInput(begPcs, pk) + " | T.Ret " + piecesToCtnPcInput(rPcs, pk) + " | Stock " + piecesToCtnPcInput(soldPcs, pk) + " | POS " + piecesToCtnPcInput(posPcs, pk) + " | Diff " + (diffPcs === 0 ? "0" : formatPiecesBadge(diffPcs, pk)));
            }
          }
        }
      });
      if (lines.length === 1) lines.push("No movements.");
      copyTextUniversal(lines.join("\n"), function() { notify("Copied"); });
    };

    document.getElementById("btnAddCustom").onclick = function() {
      var n = document.getElementById("cusName").value.trim();
      var p = sanitizePositiveNumber(document.getElementById("cusPrice").value, 4);
      var q = sanitizePositiveNumber(document.getElementById("cusQty").value, 4);
      if (!n || p <= 0 || q <= 0) return notify("Enter Item, Price & Qty");
      var newId = generateUid();
      var cusKey = "cus_" + newId;
      State.cart.unshift({ id: newId, key: cusKey, name: n, price: p, qty: q, total: round2(p * q) });
      State.activeCartKey = cusKey;
      document.getElementById("cusName").value = "";
      document.getElementById("cusPrice").value = "";
      document.getElementById("cusQty").value = "1";
      setCmdMode("default");
      saveDraftStorage();
      render();
      notify("Added");
    };

    document.getElementById("btnToggleExpandOrder").onclick = function() { setOrderExpanded(); };
    document.getElementById("btnClearOrder").onclick = function() {
      if (State.cart.length === 0 && !document.getElementById("editOrderId").value) return;
      requireConfirmation(this, "Clear?", function() {
        clearOrderState();
        render();
      });
    };

    document.getElementById("btnSaveOrder").onclick = function() {
      if (State.cart.length === 0) return notify("Empty Cart");
      var t = calcOrderTotals();
      if (t.grand <= 0) return notify("Invalid Total");
      var pTot = getPaymentTotals();
      var paid = round2(pTot.cash + pTot.transfer);
      var credVal = round2(Math.max(t.grand - paid, 0));
      var netTransfer = round2(Math.min(pTot.transfer, t.grand));
      var remAfterTransfer = round2(Math.max(t.grand - netTransfer, 0));
      var netCash = round2(Math.min(pTot.cash, remAfterTransfer));
      var shop = document.getElementById("inpShop").value.trim();
      if (credVal > 0.009 && !shop && State.settings.requireShopForDebt !== false) return notify("Shop Required for Debt");
      if (!shop) shop = "Walk-in";
      var now = new Date();
      var editId = document.getElementById("editOrderId").value;
      var existingRec = editId ? State.history.find(function(h) { return String(h.id) === String(editId); }) : null;
      var rec = {
        id: existingRec ? existingRec.id : generateUid(),
        shop: shop,
        date: existingRec ? existingRec.date : formatShortDate(now, true),
        items: JSON.parse(JSON.stringify(State.cart)),
        payments: JSON.parse(JSON.stringify(State.currentPayments)),
        grand: t.grand,
        cash: netCash,
        transfer: netTransfer,
        credit: credVal,
        bankRef: document.getElementById("inpBankRef").value.trim()
      };
      if (_isSavingOrder) return;
      _isSavingOrder = true;
      try {
        if (existingRec) State.history = State.history.map(function(h) { return h.id === rec.id ? rec : h; });
        else {
          State.history.unshift(rec);
          State.selectedDateKey = "today";
          State.histFilter = "all";
          var hs2 = document.getElementById("inpHistSearch");
          if (hs2) hs2.value = "";
        }
        clearOrderState();
        saveStorage();
        fireSuccessBurst();
        switchView("history");
        notify("Saved");
      } finally {
        setTimeout(function() { _isSavingOrder = false; }, 300);
      }
    };

    document.getElementById("btnWipeHistory").onclick = function() {
      if (State.history.length === 0 && State.expenses.length === 0 && Object.keys(State.dailyStock).length === 0 && Object.keys(State.dailyNotes).length === 0) return;
      requireConfirmation(this, "Wipe All?", function() {
        saveSafetySnapshot("Before Reset");
        State.history = [];
        State.expenses = [];
        State.dailyStock = {};
        State.dailyNotes = {};
        clearOrderState();
        saveStorage();
        render();
        notify("Logs Reset");
      });
    };

    document.getElementById("btnCancelSkuEdit").onclick = resetSkuForm;

    document.getElementById("btnSaveSku").onclick = function() {
      var n = document.getElementById("skuName").value.trim();
      var cat = document.getElementById("skuCategory").value.trim();
      var pcP = sanitizePositiveNumber(document.getElementById("skuPrice").value, 4);
      var pk = Math.max(1, parseInt(document.getElementById("skuPack").value, 10) || 1);
      var editId = document.getElementById("editSkuId").value;
      if (!n || pcP <= 0) return notify("Enter Name & Price");
      cat = cat ? formatCategoryLabel(cat) : "";
      var ctnP = round2(pcP * pk);
      if (editId) {
        State.products.forEach(function(x) {
          if (String(x.id) === String(editId)) {
            x.name = n; x.category = cat; x.pcPrice = pcP; x.price = ctnP; x.pack = pk;
            State.cart.forEach(function(cItem) {
              var prefix = String(x.id) + "_";
              if (String(cItem.key || "").indexOf(prefix) === 0) {
                var pcs = getCartItemPieces(cItem, x);
                var cspsStr = piecesToCtnPcInput(pcs, pk);
                cItem.key = getProductCartKey(x);
                cItem.name = n;
                cItem.price = round4(pcP);
                cItem.pack = pk;
                cItem.pieces = pcs;
                cItem.csps = cspsStr;
                cItem.qty = parseFloat(cspsStr) || 0;
                cItem.total = round2(pcs * pcP);
              }
            });
          }
        });
      } else {
        var newId = generateUid();
        State.products.unshift({ id: newId, name: n, category: cat, pcPrice: pcP, price: ctnP, pack: pk, unit: (State.settings.defaultUnit || "ctn"), hidden: false });
        State.activeProdId = newId;
      }
      resetSkuForm();
      saveStorage();
      render();
      notify("Saved");
    };

    document.getElementById("btnDownloadFile").onclick = function() {
      try {
        var jsonPayload = getBackupJson();
        var safeStore = ((State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex_POS").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Muhex_POS";
        var fileName = safeStore + "_Backup_" + new Date().toISOString().slice(0, 10) + ".json";
        safeStorageSet("ul_pos_last_backup_v11", String(Date.now()));
        updateSafetyStatusUI();
        if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === "function") {
          window.AndroidBridge.saveFile(fileName, jsonPayload);
          notify("Backup Saved");
          return;
        }
        var blob = new Blob([jsonPayload], { type: "application/json;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
        fireSuccessBurst("Backup Saved"); notify("Downloaded");
      } catch (e) {
        document.getElementById("btnExportText").click();
      }
    };

    document.getElementById("btnOpenFile").onclick = function() {
      document.getElementById("inpBackupFile").value = "";
      document.getElementById("inpBackupFile").click();
    };

    document.getElementById("inpBackupFile").onchange = function(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function(ev) { restoreFromJsonString(ev.target.result, false); };
      r.onerror = function() { notify("Could not read file"); };
      r.readAsText(f);
    };

    document.getElementById("btnExportText").onclick = function() {
      var p = getBackupJson();
      document.getElementById("importTextBox").style.display = "none";
      document.getElementById("exportTextBox").style.display = "block";
      document.getElementById("outBackupText").value = p;
      copyTextUniversal(p, function(ok) { notify(ok ? "Copied" : "Select & Copy"); });
    };

    document.getElementById("btnImportText").onclick = function() {
      document.getElementById("exportTextBox").style.display = "none";
      document.getElementById("importTextBox").style.display = "block";
    };

    document.getElementById("btnRestoreModeMerge").onclick = function() {
      if (restoreFromJsonString(document.getElementById("inpRestoreText").value, true)) {
        document.getElementById("inpRestoreText").value = "";
        document.getElementById("importTextBox").style.display = "none";
      }
    };

    document.getElementById("btnRestoreModeReplace").onclick = function() {
      requireConfirmation(this, "Overwrite?", function() {
        if (restoreFromJsonString(document.getElementById("inpRestoreText").value, false)) {
          document.getElementById("inpRestoreText").value = "";
          document.getElementById("importTextBox").style.display = "none";
        }
      });
    };

    document.getElementById("btnUndoRecovery").onclick = function() {
      requireConfirmation(this, "Undo?", function() {
        var stack = safeStorageGet("ul_pos_safety_stack_v11", []);
        var snap = (Array.isArray(stack) && stack.length > 0) ? stack.shift() : safeStorageGet("ul_pos_safety_snap_v11", null);
        if (!snap || !snap.data) return notify("No Snapshot");
        if (Array.isArray(stack) && stack.length > 0) {
          safeStorageSet("ul_pos_safety_stack_v11", stack);
          try { localStorage.removeItem("ul_pos_safety_snap_v11"); } catch (e) {}
        } else {
          try {
            localStorage.removeItem("ul_pos_safety_stack_v11");
            localStorage.removeItem("ul_pos_safety_snap_v11");
          } catch (e) {}
        }
        restoreFromJsonString(snap.data, false, true);
        notify("Recovered: " + (snap.reason || "State"));
      });
    };

    // Calculator bindings
    document.getElementById("btnOledHistory").onclick = function(e) {
      e.stopPropagation();
      playIconAnim(this, 540);
      var d = document.getElementById("oledHistDrawer");
      var isOpen = d.classList.contains("open");
      closeOledDrawers();
      if (!isOpen) { d.classList.add("open"); this.classList.add("active"); }
    };

    var btnUndoEl = document.getElementById("btnOledUndo");
    if (btnUndoEl) {
      btnUndoEl.onclick = function(e) {
        e.stopPropagation();
        closeOledDrawers();
        undoCalcEdit();
      };
    }

    document.getElementById("oledDisplayArea").onclick = function(e) {
      closeOledDrawers();
      if (!State.calc.exp) return;
      var ch = e.target.closest(".calc-ch, .calc-comma");
      var mainEl = document.getElementById("calcMain");
      if (ch && mainEl && mainEl.contains(ch)) {
        var idx = parseInt(ch.getAttribute("data-i"), 10);
        if (!isNaN(idx)) {
          if (ch.classList.contains("calc-comma")) {
            State.calc.cursor = idx;
          } else {
            var rect = ch.getBoundingClientRect();
            State.calc.cursor = (e.clientX < rect.left + rect.width / 2) ? idx : (idx + 1);
          }
          if (State.calc.isEvaluated) State.calc.isEvaluated = false;
          updateCalcUI();
          return;
        }
      }
      if (e.target.closest("#calcMain")) {
        var spans = mainEl.querySelectorAll(".calc-ch");
        if (spans.length > 0) {
          var firstRect = spans[0].getBoundingClientRect();
          State.calc.cursor = (e.clientX < firstRect.left) ? 0 : State.calc.exp.length;
        } else {
          State.calc.cursor = State.calc.exp.length;
        }
        if (State.calc.isEvaluated) State.calc.isEvaluated = false;
        updateCalcUI();
      }
    };

    document.getElementById("padKeys").onclick = function(e) {
      closeOledDrawers();
      var btn = e.target.closest(".oled-key");
      if (!btn) return;
      var k = btn.getAttribute("data-k");
      if (!k) return;

      if (k === "C") {
        if (State.calc.exp || State.calc.isEvaluated) pushCalcUndo();
        State.calc.exp = "";
        State.calc.ans = "";
        State.calc.cursor = 0;
        State.calc.isEvaluated = false;
      } else if (k === "BKS") {
        if (State.calc.isEvaluated) {
          pushCalcUndo();
          State.calc.isEvaluated = false;
          if (State.calc.exp.length > 0) {
            State.calc.exp = State.calc.exp.slice(0, -1);
            State.calc.cursor = State.calc.exp.length;
          }
        } else {
          var delPos = getCalcCursor();
          if (delPos > 0) {
            pushCalcUndo();
            State.calc.exp = State.calc.exp.slice(0, delPos - 1) + State.calc.exp.slice(delPos);
            State.calc.cursor = delPos - 1;
          }
        }
      } else if (k === "=") {
        var finalRes = evaluateCalcString(State.calc.exp);
        if (finalRes !== null) {
          pushCalcUndo();
          pushCalcTape(State.calc.exp, finalRes);
          State.calc.ans = finalRes;
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = true;
        } else if (State.calc.lastError === "div0") {
          notify("Can't divide by 0");
        }
      } else if (k === "()") {
        pushCalcUndo();
        if (State.calc.isEvaluated) {
          State.calc.exp = "(" + String(State.calc.ans || 0);
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = false;
        } else {
          var pPos = getCalcCursor();
          var pBefore = State.calc.exp.slice(0, pPos);
          var pAfter = State.calc.exp.slice(pPos);
          var openCnt = (pBefore.match(/\(/g) || []).length;
          var closeCnt = (pBefore.match(/\)/g) || []).length;
          var lastCh = pBefore.slice(-1);
          var pIns = "(";
          if (openCnt > closeCnt && /[0-9\)%]/.test(lastCh)) pIns = ")";
          else if (/[0-9\)%]/.test(lastCh)) pIns = "*(";
          State.calc.exp = pBefore + pIns + pAfter;
          State.calc.cursor = pPos + pIns.length;
        }
      } else {
        pushCalcUndo();
        if (State.calc.isEvaluated) {
          if (/[0-9]/.test(k)) State.calc.exp = k;
          else if (k === ".") State.calc.exp = "0.";
          else if (["+", "-", "*", "/", "%"].indexOf(k) !== -1) State.calc.exp = String(State.calc.ans) + k;
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = false;
        } else {
          var cPos = getCalcCursor();
          var before = State.calc.exp.slice(0, cPos);
          var after = State.calc.exp.slice(cPos);
          var last = before.slice(-1);
          if (k === ".") {
            var leftNum = (before.match(/\d*\.?\d*$/) || [""])[0];
            var rightNum = (after.match(/^\d*\.?\d*/) || [""])[0];
            if ((leftNum + rightNum).indexOf(".") === -1) {
              var dotIns = /[0-9]/.test(last) ? "." : "0.";
              State.calc.exp = before + dotIns + after;
              State.calc.cursor = cPos + dotIns.length;
            }
          } else if (k === "%") {
            if (/[0-9\)]/.test(last)) {
              State.calc.exp = before + "%" + after;
              State.calc.cursor = cPos + 1;
            }
          } else if (["+", "-", "*", "/"].indexOf(k) !== -1) {
            if (["+", "-", "*", "/"].indexOf(last) !== -1) {
              State.calc.exp = before.slice(0, -1) + k + after;
              State.calc.cursor = cPos;
            } else if (before || k === "-") {
              State.calc.exp = before + k + after;
              State.calc.cursor = cPos + 1;
            }
          } else {
            var digitIns = (last === "%" || last === ")") ? ("*" + k) : k;
            State.calc.exp = before + digitIns + after;
            State.calc.cursor = cPos + digitIns.length;
          }
        }
      }
      updateCalcUI();
    };

    document.getElementById("btnClearTape").onclick = function() {
      requireConfirmation(this, "Clear?", function() {
        State.calc.tape = [];
        safeStorageSet("ul_pos_calc_v11", { mem: State.calc.mem, tape: State.calc.tape });
        renderCalcTape();
        notify("Cleared");
      });
    };

    ["dailyReportSelector", "histDateSelector", "stockDateSelector"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.onchange = function() {
          State.selectedDateKey = this.value;
          State.histPageLimit = 40;
          render();
        };
      }
    });


    // Enter-key ergonomics across forms
    ["expAmt", "expDesc"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            document.getElementById("btnAddExp").click();
          }
        });
      }
    });

    ["cusName", "cusPrice", "cusQty"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            if (id === "cusName") document.getElementById("cusPrice").focus();
            else document.getElementById("btnAddCustom").click();
          }
        });
      }
    });

    ["skuName", "skuCategory", "skuPrice", "skuPack"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            if (id === "skuName") document.getElementById("skuPrice").focus();
            else document.getElementById("btnSaveSku").click();
          }
        });
      }
    });

    document.getElementById("inpUniQty").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        this.blur();
      }
    });

    document.getElementById("payAmountInput").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("btnAddCashPay").click();
      }
    });

    document.getElementById("inpShop").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("btnSaveOrder").click();
      }
    });

    document.addEventListener("keydown", function(e) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      var inField = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");

      if (e.key === "Escape") {
        var cModal = document.getElementById("appConfirmModal");
        if (cModal && cModal.classList.contains("open")) { closeConfirmModal(); return; }
        if (State.payExpanded) { togglePayDrawer(false); return; }
        var expBox = document.getElementById("expenseFormBox");
        if (expBox && expBox.style.display !== "none") { expBox.style.display = "none"; return; }
        var cmdBar = document.getElementById("posCmdBar");
        if (cmdBar && cmdBar.classList.contains("mode-active")) { setCmdMode("default"); return; }
        closeOledDrawers();
        return;
      }

      if (!inField && document.body.classList.contains("on-calc-tab")) {
        if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
          e.preventDefault();
          undoCalcEdit();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
          e.preventDefault();
          if (State.calc.isEvaluated) State.calc.isEvaluated = false;
          var curIdx = getCalcCursor();
          if (e.key === "ArrowLeft") State.calc.cursor = Math.max(0, curIdx - 1);
          else if (e.key === "ArrowRight") State.calc.cursor = Math.min(State.calc.exp.length, curIdx + 1);
          else if (e.key === "Home") State.calc.cursor = 0;
          else if (e.key === "End") State.calc.cursor = State.calc.exp.length;
          updateCalcUI();
          return;
        }
        var keyMap = {
          "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
          "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
          ".": ".", "+": "+", "-": "-", "*": "*", "/": "/", "%": "%",
          "Enter": "=", "=": "=", "Backspace": "BKS", "Delete": "C", "c": "C", "C": "C",
          "(": "()", ")": "()"
        };
        var mapped = keyMap[e.key];
        if (mapped) {
          e.preventDefault();
          var targetKey = document.querySelector('#padKeys .oled-key[data-k="' + mapped + '"]');
          if (targetKey) targetKey.click();
        }
      }
    });

    window.addEventListener("pagehide", saveStorage);
    window.addEventListener("beforeunload", saveStorage);
    document.addEventListener("visibilitychange", function() {
      if (document.visibilityState === "hidden") saveStorage();
    });
    window.addEventListener("error", function() {
      try { saveStorage(); } catch (err) {}
    });
    window.addEventListener("resize", syncNavGlowBar);
    window.addEventListener("storage", function(ev) {
      if (ev && ev.key === "ul_pos_last_save_v11") {
        var p = safeStorageGet("ul_pos_prod_v11", null);
        var h = safeStorageGet("ul_pos_hist_v11", null);
        var e = safeStorageGet("ul_pos_exp_v11", null);
        var s = safeStorageGet("ul_pos_stock_v11", null);
        var n = safeStorageGet("ul_pos_notes_v11", null);
        var st = safeStorageGet("ul_pos_settings_v11", null);
        if (Array.isArray(p)) State.products = sanitizeProducts(p);
        if (Array.isArray(h)) State.history = sanitizeHistory(h);
        if (Array.isArray(e)) State.expenses = sanitizeExpenses(e);
        if (s && typeof s === "object") State.dailyStock = sanitizeDailyStock(s);
        if (n && typeof n === "object") State.dailyNotes = sanitizeDailyNotes(n);
        if (st) applySettingsObject(st);
        render();
      }
    });


  }

