  function bindPosEvents() {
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

  }

