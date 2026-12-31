  /* ==========================================================================
     8. CART & TRANSACTION CONTROLLERS
     ========================================================================== */
  function setCartItemPieces(prod, newPieces) {
    var pk = Math.max(1, prod.pack || 1);
    var pcRate = getPiecePrice(prod);
    var key = getProductCartKey(prod);
    var pcs = Math.max(0, Math.round(newPieces));
    var existingIdx = -1;
    State.cart.forEach(function(c, idx) {
      if (c.key === key || String(c.key || "").indexOf(String(prod.id) + "_") === 0) existingIdx = idx;
    });
    if (pcs <= 0) {
      if (existingIdx !== -1) State.cart.splice(existingIdx, 1);
      if (State.cart.length === 0) {
        var edEl = document.getElementById("editOrderId");
        if (edEl) edEl.value = "";
      }
    } else {
      var cspsStr = piecesToCtnPcInput(pcs, pk);
      var totalVal = round2(pcs * pcRate);
      if (existingIdx !== -1) {
        var existing = State.cart[existingIdx];
        existing.key = key;
        existing.name = prod.name;
        existing.price = pcRate;
        existing.pack = pk;
        existing.pieces = pcs;
        existing.csps = cspsStr;
        existing.qty = parseFloat(cspsStr) || 0;
        existing.total = totalVal;
      } else {
        _lastAnimatedCartKey = key;
        State.cart.unshift({
          id: generateUid(),
          key: key,
          name: prod.name,
          price: pcRate,
          pack: pk,
          pieces: pcs,
          csps: cspsStr,
          qty: parseFloat(cspsStr) || 0,
          total: totalVal
        });
      }
    }
    State.activeProdId = prod.id;
    State.activeCartKey = key;
    saveDraftStorage();
    render();
    if (existingIdx === -1 && pcs > 0) {
      var rList = document.getElementById("receiptList");
      if (rList) rList.scrollTop = 0;
    }
  }

  function adjustCartItem(prod, delta) {
    var pk = Math.max(1, prod.pack || 1);
    var unitStepPcs = (prod.unit === "pc") ? 1 : (prod.unit === "doz" ? 12 : pk);
    var existing = findProductCartItem(prod);
    var curPcs = existing ? getCartItemPieces(existing, prod) : 0;
    var nextPcs = curPcs + Math.round(delta * unitStepPcs);
    setCartItemPieces(prod, nextPcs);
  }

  function adjustActiveTarget(delta) {
    var target = getActiveTarget();
    if (!target) return;
    if (target.mode === "custom" && target.cartItem) {
      target.cartItem.qty = round4(target.cartItem.qty + delta);
      target.cartItem.total = round2(target.cartItem.qty * target.cartItem.price);
      if (target.cartItem.qty <= 0) {
        State.cart = State.cart.filter(function(c) { return c.key !== target.cartItem.key; });
        State.activeCartKey = null;
      }
      saveDraftStorage();
      render();
    } else if (target.mode === "product" && target.prod) {
      adjustCartItem(target.prod, delta);
    }
  }

  function setCmdMode(mode) {
    var bar = document.getElementById("posCmdBar");
    var defView = document.getElementById("cmdDefaultView");
    var sView = document.getElementById("cmdSearchView");
    var cView = document.getElementById("cmdCustomView");
    if (mode === "search") {
      defView.style.display = "none";
      cView.classList.remove("open");
      sView.classList.add("open");
      bar.classList.add("mode-active");
      document.getElementById("inpFilter").focus();
    } else if (mode === "custom") {
      defView.style.display = "none";
      sView.classList.remove("open");
      cView.classList.add("open");
      bar.classList.add("mode-active");
      document.getElementById("cusName").focus();
    } else {
      sView.classList.remove("open");
      cView.classList.remove("open");
      defView.style.display = "flex";
      bar.classList.remove("mode-active");
      if (document.getElementById("inpFilter").value !== "") {
        document.getElementById("inpFilter").value = "";
        render();
      }
    }
  }

  function setOrderExpanded(forceState) {
    var viewPos = document.getElementById("view-pos");
    var btn = document.getElementById("btnToggleExpandOrder");
    var ico = document.getElementById("icoExpandOrder");
    var isExp = typeof forceState === "boolean" ? forceState : !viewPos.classList.contains("order-expanded");
    State.orderExpanded = isExp;
    viewPos.classList.toggle("order-expanded", isExp);
    if (btn) btn.classList.toggle("active", isExp);
    if (ico) {
      ico.innerHTML = isExp
        ? '<polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line>'
        : '<polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line>';
    }
  }

  function addPayment(type) {
    var inp = document.getElementById("payAmountInput");
    var val = sanitizePositiveNumber(inp.value, 2);
    if (val <= 0) {
      var rem = round2(calcOrderTotals().grand - getPaymentTotals().cash - getPaymentTotals().transfer);
      if (rem > 0) val = rem;
      else return notify("Enter Amount");
    }
    State.currentPayments.push({ id: generateUid(), type: type, amount: val });
    inp.value = "";
    if (typeof window._muhexSyncKeypadInput === "function") {
      window._muhexSyncKeypadInput(inp);
    }
    saveDraftStorage();
    render();
  }

  function resetSkuForm() {
    document.getElementById("skuName").value = "";
    document.getElementById("skuCategory").value = "";
    document.getElementById("skuPrice").value = "";
    document.getElementById("skuPack").value = "24";
    document.getElementById("editSkuId").value = "";
    document.getElementById("lblSkuForm").textContent = "Product";
    document.getElementById("btnCancelSkuEdit").style.display = "none";
  }

  function restoreFromJsonString(raw, mergeMode, skipSnapshot) {
    var c = (raw || "").trim();
    var f = c.indexOf("{");
    var l = c.lastIndexOf("}");
    if (f !== -1 && l > f) c = c.substring(f, l + 1);
    try {
      var d = JSON.parse(c);
      if (!d || typeof d !== "object") throw new Error("Invalid");
      var hasValidKey = Array.isArray(d.products) || Array.isArray(d.history) || Array.isArray(d.expenses) || (d.dailyStock && typeof d.dailyStock === "object") || (d.dailyNotes && typeof d.dailyNotes === "object") || Array.isArray(d.bankSms) || (d.settings && typeof d.settings === "object");
      if (!hasValidKey) throw new Error("Empty schema");

      if (!skipSnapshot) saveSafetySnapshot("Before Restore");

      var inProds = Array.isArray(d.products) ? sanitizeProducts(d.products) : [];
      var inHist = Array.isArray(d.history) ? sanitizeHistory(d.history) : [];
      var inExp = Array.isArray(d.expenses) ? sanitizeExpenses(d.expenses) : [];
      var inStock = (d.dailyStock && typeof d.dailyStock === "object") ? sanitizeDailyStock(d.dailyStock) : {};
      var inNotes = (d.dailyNotes && typeof d.dailyNotes === "object") ? sanitizeDailyNotes(d.dailyNotes) : {};
      var inSms = Array.isArray(d.bankSms) ? sanitizeBankSms(d.bankSms) : [];

      if (mergeMode) {
        var pMap = {};
        State.products.forEach(function(p) { pMap[p.id] = p; });
        inProds.forEach(function(p) { if (!pMap[p.id]) State.products.push(p); });

        var hMap = {};
        State.history.forEach(function(h) { hMap[h.id] = true; });
        inHist.forEach(function(h) { if (!hMap[h.id]) State.history.push(h); });
        State.history.sort(function(a, b) { return b.id - a.id; });

        var eMap = {};
        State.expenses.forEach(function(ex) { eMap[ex.id] = true; });
        inExp.forEach(function(ex) { if (!eMap[ex.id]) State.expenses.push(ex); });
        State.expenses.sort(function(a, b) { return b.id - a.id; });

        Object.keys(inStock).forEach(function(dk) {
          if (!State.dailyStock[dk]) State.dailyStock[dk] = inStock[dk];
          else {
            Object.keys(inStock[dk]).forEach(function(pid) {
              if (!State.dailyStock[dk][pid]) State.dailyStock[dk][pid] = inStock[dk][pid];
            });
          }
        });
        Object.keys(inNotes).forEach(function(dk) {
          if (!State.dailyNotes[dk]) State.dailyNotes[dk] = inNotes[dk];
          else {
            var existingIds = {};
            State.dailyNotes[dk].forEach(function(x) { existingIds[x.id] = true; });
            inNotes[dk].forEach(function(x) { if (!existingIds[x.id]) State.dailyNotes[dk].push(x); });
          }
        });
        if (inSms.length > 0) {
          State.bankSms = sanitizeBankSms((State.bankSms || []).concat(inSms));
        }
      } else {
        if (inProds.length > 0 || Array.isArray(d.products)) State.products = inProds;
        if (Array.isArray(d.history)) State.history = inHist;
        if (Array.isArray(d.expenses)) State.expenses = inExp;
        if (d.dailyStock && typeof d.dailyStock === "object") State.dailyStock = inStock;
        if (d.dailyNotes && typeof d.dailyNotes === "object") State.dailyNotes = inNotes;
        if (Array.isArray(d.bankSms)) State.bankSms = inSms;
      }
      if (d.settings && typeof d.settings === "object") {
        applySettingsObject(d.settings);
        applyAppTheme(State.settings.surfaceTheme === "dark" || State.settings.surfaceTheme === "amoled");
      }

      State.history.forEach(function(hRec) { if (hRec && Number(hRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(hRec.id); });
      State.expenses.forEach(function(exRec) { if (exRec && Number(exRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(exRec.id); });
      State.products.forEach(function(pRec) { if (pRec && Number(pRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(pRec.id); });
      (State.bankSms || []).forEach(function(smRec) { if (smRec && Number(smRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(smRec.id); });
      Object.keys(State.dailyNotes || {}).forEach(function(dk) {
        (State.dailyNotes[dk] || []).forEach(function(nRec) {
          if (nRec && Number(nRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(nRec.id);
        });
      });

      State.activeProdId = State.products[0] ? State.products[0].id : null;
      saveStorage();
      render();
      notify(mergeMode ? "Merged" : "Restored");
      return true;
    } catch (e) {
      notify("Invalid JSON");
      return false;
    }
  }

