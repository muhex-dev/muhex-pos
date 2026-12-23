  /* ==========================================================================
     3. CALCULATION HELPERS (SALES, DEBTS, EXPENSES, STOCK, CALCULATOR)
     ========================================================================== */
  function getPiecePrice(p) {
    var pk = Math.max(1, parseInt(p.pack, 10) || 1);
    if (p.pcPrice !== undefined && !isNaN(p.pcPrice) && Number(p.pcPrice) > 0) return round4(p.pcPrice);
    return round4(Number(p.price || 0) / pk);
  }

  function getProductCategory(p) {
    return (p && p.category && String(p.category).trim()) ? formatCategoryLabel(p.category) : "";
  }

  function getUnitRate(p) {
    var pk = Math.max(1, parseInt(p.pack, 10) || 1);
    var pcRate = getPiecePrice(p);
    if (p.unit === "pc") return { label: "Pc", rate: round4(pcRate) };
    if (p.unit === "doz") return { label: "Doz", rate: round4(pcRate * 12) };
    return { label: "Ctn", rate: round4(pcRate * pk) };
  }

  function calcOrderTotals() {
    var grandCents = 0;
    State.cart.forEach(function(c) {
      grandCents += Math.round(round2(c.total) * 100);
    });
    return { grand: round2(grandCents / 100) };
  }

  function normalizeCartItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    var mergedCart = [];
    var byProdId = {};
    rawItems.forEach(function(c) {
      if (!c || !c.name) return;
      var kStr = String(c.key || "");
      if (kStr.indexOf("cus_") === 0) {
        var q = sanitizePositiveNumber(c.qty, 4);
        var p = sanitizePositiveNumber(c.price, 4);
        if (q > 0) mergedCart.push({ id: c.id || generateUid(), key: kStr, name: String(c.name), price: p, qty: q, total: round2(q * p) });
        return;
      }
      var pId = parseFloat(kStr.split("_")[0]);
      var prod = State.products.find(function(x) { return x.id === pId; });
      if (!prod) {
        var cleanN = String(c.name).replace(/\s*\[(Ctn|Pc|Doz|cs\.ps)\]$/i, "").trim().toLowerCase();
        prod = State.products.find(function(x) { return x.name.toLowerCase() === cleanN; });
      }
      if (!prod) {
        mergedCart.push(c);
        return;
      }
      var pcs = getCartItemPieces(c, prod);
      if (pcs <= 0) return;
      if (byProdId[prod.id]) {
        byProdId[prod.id].pieces += pcs;
      } else {
        var entry = { id: c.id || generateUid(), key: getProductCartKey(prod), name: prod.name, price: getPiecePrice(prod), pack: Math.max(1, prod.pack || 1), pieces: pcs, csps: "0", qty: 0, total: 0 };
        byProdId[prod.id] = entry;
        mergedCart.push(entry);
      }
    });
    Object.keys(byProdId).forEach(function(pid) {
      var prod = State.products.find(function(x) { return String(x.id) === String(pid); });
      var pk = prod ? Math.max(1, prod.pack || 1) : 1;
      var item = byProdId[pid];
      item.csps = piecesToCtnPcInput(item.pieces, pk);
      item.qty = parseFloat(item.csps) || 0;
      item.total = round2(item.pieces * item.price);
    });
    return mergedCart;
  }

  function getCartItemPieces(c, prod) {
    if (!c) return 0;
    if (typeof c.pieces === "number" && isFinite(c.pieces)) return Math.max(0, Math.round(c.pieces));
    var pk = prod ? Math.max(1, prod.pack || 1) : 1;
    var kStr = String(c.key || "");
    if (kStr.indexOf("_csps") !== -1) return parseCtnPcToPieces(c.csps !== undefined ? c.csps : c.qty, pk);
    var uMatch = String(c.name || "").match(/\[(Ctn|Pc|Doz)\]$/i);
    var uLbl = uMatch ? uMatch[1].toLowerCase() : "ctn";
    if (uLbl === "pc") return Math.round(c.qty);
    if (uLbl === "doz") return Math.round(c.qty * 12);
    return Math.round(c.qty * pk);
  }

  function getPaymentTotals() {
    var cashCents = 0;
    var transferCents = 0;
    State.currentPayments.forEach(function(p) {
      var amtCents = Math.round(round2(p.amount) * 100);
      if (p.type === "Cash") cashCents += amtCents;
      else if (p.type === "Transfer") transferCents += amtCents;
    });
    return { cash: round2(cashCents / 100), transfer: round2(transferCents / 100) };
  }

  // Converts Ctn.Pc notation (e.g. "12.5" = 12 cartons + 5 pieces) into exact pieces
  function parseCtnPcToPieces(val, pack) {
    var pk = Math.max(1, parseInt(pack, 10) || 1);
    if (val === null || val === undefined || val === "") return 0;
    var str = String(val).replace(/[^0-9.]/g, "").trim();
    if (!str) return 0;
    var parts = str.split(".");
    var ctn = Math.max(0, parseInt(parts[0], 10) || 0);
    var pc = (parts.length > 1 && parts[1] !== "") ? Math.max(0, parseInt(parts[1], 10) || 0) : 0;
    return (ctn * pk) + pc;
  }

  function piecesToCtnPcInput(totalPcs, pack) {
    var pk = Math.max(1, parseInt(pack, 10) || 1);
    var pcs = Math.max(0, Math.round(Number(totalPcs) || 0));
    var ctn = Math.floor(pcs / pk);
    var remPc = pcs % pk;
    return remPc > 0 ? (ctn + "." + remPc) : String(ctn);
  }

  function formatPiecesBadge(totalPcs, pack) {
    var pk = Math.max(1, parseInt(pack, 10) || 1);
    var pcs = Math.round(Number(totalPcs) || 0);
    if (pcs === 0) return "0 cs";
    var neg = pcs < 0 ? "-" : "";
    var absPcs = Math.abs(pcs);
    var ctn = Math.floor(absPcs / pk);
    var remPc = absPcs % pk;
    if (ctn > 0 && remPc > 0) return neg + ctn + "." + remPc + " cs.ps";
    if (ctn > 0) return neg + ctn + " cs";
    return neg + "0." + remPc + " cs.ps";
  }

  function fmtSummaryCtnPc(ctn, pc) {
    if (ctn === 0 && pc === 0) return "0";
    if (pc === 0) return ctn + "c";
    if (ctn === 0) return pc + "p";
    return ctn + "c " + pc + "p";
  }

  function computeLedgerMetrics(activeDate) {
    var revCents = 0, cashCents = 0, bankCents = 0, creditCents = 0, expCents = 0;
    var skuMap = {};
    var shopDebts = {};
    var unitTotals = { Ctn: 0, Pc: 0, Doz: 0, Cus: 0 };
    var feed = [];
    var orderCount = 0, paidCount = 0, bankCount = 0, creditCount = 0, expCount = 0;

    State.history.forEach(function(rec) {
      var recDateKey = toDateKey(rec.id);
      if (activeDate === "all" || activeDate === recDateKey) {
        var recCashCents = Math.round(round2(rec.cash) * 100);
        var recBankCents = Math.round(round2(rec.transfer) * 100);
        if (activeDate !== "all" && Array.isArray(rec.payments)) {
          rec.payments.forEach(function(pm) {
            if (pm && pm.settledDateKey && pm.settledDateKey !== recDateKey) {
              var pCents = Math.round(round2(pm.amount) * 100);
              if (pm.type === "Cash") recCashCents = Math.max(0, recCashCents - pCents);
              else if (pm.type === "Transfer") recBankCents = Math.max(0, recBankCents - pCents);
            }
          });
        }
        revCents += Math.round(round2(rec.grand) * 100);
        cashCents += recCashCents;
        bankCents += recBankCents;
        creditCents += Math.round(round2(rec.credit) * 100);
        orderCount++;
        if (round2(rec.credit) <= 0.009) paidCount++;
        if (recBankCents > 0) bankCount++;
        if (round2(rec.credit) > 0.009) {
          creditCount++;
          var sName = rec.shop || "Walk-in";
          if (!shopDebts[sName]) shopDebts[sName] = { shop: sName, debtCents: 0, count: 0 };
          shopDebts[sName].debtCents += Math.round(round2(rec.credit) * 100);
          shopDebts[sName].count++;
        }
        if (Array.isArray(rec.items)) {
          rec.items.forEach(function(ln) {
            var kStr = String(ln.key || "");
            var isCus = kStr.indexOf("cus_") === 0;
            var baseName = isCus ? String(ln.name) : String(ln.name).replace(/\s*\[(Ctn|Pc|Doz|cs\.ps)\]$/i, "").trim();
            var matchedProd = !isCus ? State.products.find(function(x) { return String(x.id) === kStr.split("_")[0] || x.name.toLowerCase() === baseName.toLowerCase(); }) : null;
            var itemPack = (ln.pack && parseInt(ln.pack, 10) > 0) ? parseInt(ln.pack, 10) : (matchedProd ? Math.max(1, matchedProd.pack || 1) : 1);
            var mapKey = matchedProd ? ("prod:" + matchedProd.id) : ((isCus ? "cus:" : "del:") + baseName.toLowerCase());
            var displayName = matchedProd ? matchedProd.name : baseName;
            if (!skuMap[mapKey]) skuMap[mapKey] = { name: displayName, prodId: matchedProd ? matchedProd.id : null, qty: 0, pcs: 0, pack: itemPack, isCus: isCus, revCents: 0 };
            if (isCus) {
              skuMap[mapKey].qty = round4(skuMap[mapKey].qty + round4(ln.qty));
              unitTotals.Cus = round4((unitTotals.Cus || 0) + round4(ln.qty));
            } else {
              var pcs = getCartItemPieces(ln, matchedProd);
              skuMap[mapKey].pcs += pcs;
              skuMap[mapKey].qty = parseFloat(piecesToCtnPcInput(skuMap[mapKey].pcs, skuMap[mapKey].pack)) || 0;
              var pk = skuMap[mapKey].pack;
              unitTotals.Ctn = (unitTotals.Ctn || 0) + Math.floor(pcs / pk);
              unitTotals.Pc = (unitTotals.Pc || 0) + (pcs % pk);
            }
            skuMap[mapKey].revCents += Math.round(round2(ln.total) * 100);
          });
        }
        feed.push({ type: "order", time: rec.id, data: rec });
      } else if (activeDate !== "all" && Array.isArray(rec.payments)) {
        var settledBankOnDay = false;
        rec.payments.forEach(function(pm) {
          if (pm && pm.settledDateKey === activeDate) {
            var pCents = Math.round(round2(pm.amount) * 100);
            if (pm.type === "Cash") cashCents += pCents;
            else if (pm.type === "Transfer") {
              bankCents += pCents;
              if (pCents > 0) settledBankOnDay = true;
            }
          }
        });
        if (settledBankOnDay) bankCount++;
      }
    });

    State.expenses.forEach(function(ex) {
      if (activeDate === "all" || activeDate === toDateKey(ex.id)) {
        expCents += Math.round(round2(ex.amount) * 100);
        expCount++;
        feed.push({ type: "expense", time: ex.id, data: ex });
      }
    });

    feed.sort(function(a, b) { return toRealDate(b.time).getTime() - toRealDate(a.time).getTime(); });

    return {
      dayRev: round2(revCents / 100),
      dayCash: round2(cashCents / 100),
      dayBank: round2(bankCents / 100),
      dayCredit: round2(creditCents / 100),
      dayExp: round2(expCents / 100),
      unitTotals: unitTotals,
      skuList: Object.keys(skuMap).map(function(k) {
        var s = skuMap[k];
        return { name: s.name, prodId: s.prodId, qty: s.qty, pcs: s.pcs, pack: s.pack, isCus: s.isCus, rev: round2(s.revCents / 100) };
      }).sort(function(a, b) { return b.rev - a.rev; }),
      debtList: Object.keys(shopDebts).map(function(k) {
        var d = shopDebts[k];
        return { shop: d.shop, debt: round2(d.debtCents / 100), count: d.count };
      }).sort(function(a, b) { return b.debt - a.debt; }),
      feed: feed,
      orderCount: orderCount,
      paidCount: paidCount,
      bankCount: bankCount,
      creditCount: creditCount,
      expCount: expCount
    };
  }

