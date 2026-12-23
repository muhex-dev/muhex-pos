  function bindStockEvents() {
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

  }

