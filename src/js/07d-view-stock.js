  function computePosSoldForStockDate(stockDate) {
    var pieces = {};
    var values = {};
    var unmatchedValue = 0;
    State.history.forEach(function(rec) {
      if (toDateKey(rec.id) === stockDate) {
        (rec.items || []).forEach(function(ln) {
          var kStr = String(ln.key || "");
          if (kStr.indexOf("cus_") === 0) return;
          var pId = parseFloat(kStr.split("_")[0]);
          var prod = State.products.find(function(x) { return x.id === pId; });
          if (!prod) {
            var cleanN = String(ln.name).replace(/\s*\[(Ctn|Pc|Doz|cs\.ps)\]$/i, "").trim().toLowerCase();
            prod = State.products.find(function(x) { return x.name.toLowerCase() === cleanN; });
          }
          if (!prod) {
            unmatchedValue = round2(unmatchedValue + round2(ln.total));
            return;
          }
          var pcs = getCartItemPieces(ln, prod);
          pieces[prod.id] = (pieces[prod.id] || 0) + pcs;
          values[prod.id] = round2((values[prod.id] || 0) + round2(ln.total));
        });
      }
    });
    return { pieces: pieces, values: values, unmatchedValue: unmatchedValue };
  }

  function renderStockView(activeDate) {
    var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
    var posSoldData = computePosSoldForStockDate(stockDate);
    var posSoldPieces = posSoldData.pieces;
    var posSoldValue = posSoldData.values;
    var unmatchedPosVal = posSoldData.unmatchedValue || 0;

    var prevDateKey = findPreviousStockDateKey(stockDate);
    var stockProducts = State.products.filter(function(p) { return !p.hidden; });

    function readStockEntry(p) {
      return getEffectiveStockEntry(stockDate, p, prevDateKey);
    }

    function ensureWritableStockEntry(p) {
      if (!State.dailyStock[stockDate]) State.dailyStock[stockDate] = {};
      if (!State.dailyStock[stockDate][p.id]) {
        State.dailyStock[stockDate][p.id] = { yRet: getAutoYRetForProduct(p, prevDateKey), tIss: "0", tRet: "" };
      }
      return State.dailyStock[stockDate][p.id];
    }

    function computeSkuStockMetrics(p) {
      var pk = Math.max(1, p.pack || 1);
      var pcRate = getPiecePrice(p);
      var ctnRate = round2(pcRate * pk);
      var entry = readStockEntry(p);
      var yRetPcs = parseCtnPcToPieces(entry.yRet, pk);
      var tIssPcs = parseCtnPcToPieces(entry.tIss, pk);
      var hasTRet = (entry.tRet !== undefined && entry.tRet !== null && String(entry.tRet).trim() !== "");
      var tRetPcs = hasTRet ? parseCtnPcToPieces(entry.tRet, pk) : 0;
      var begPcs = yRetPcs + tIssPcs;
      var posPcs = posSoldPieces[p.id] || 0;
      var isActive = (begPcs > 0 || (hasTRet && tRetPcs > 0) || posPcs > 0);
      var isPending = (!hasTRet && isActive);
      var stockSoldPcs = hasTRet ? (begPcs - tRetPcs) : 0;
      var diffPcs = hasTRet ? (posPcs - stockSoldPcs) : 0;
      var expectedBirr = hasTRet ? round2(stockSoldPcs * pcRate) : 0;
      var actualPosBirr = round2(posSoldValue[p.id] !== undefined ? posSoldValue[p.id] : (posPcs * pcRate));
      var diffBirr = hasTRet ? round2(actualPosBirr - expectedBirr) : 0;
      return {
        pk: pk,
        pcRate: pcRate,
        ctnRate: ctnRate,
        entry: entry,
        hasTRet: hasTRet,
        isPending: isPending,
        yRetPcs: yRetPcs,
        tIssPcs: tIssPcs,
        tRetPcs: tRetPcs,
        begPcs: begPcs,
        stockSoldPcs: stockSoldPcs,
        posPcs: posPcs,
        diffPcs: diffPcs,
        expectedBirr: expectedBirr,
        actualPosBirr: actualPosBirr,
        diffBirr: diffBirr,
        isActive: isActive
      };
    }

    function updateStockSummaryTotals() {
      var sumYRetCtn = 0, sumYRetPc = 0;
      var sumTIssCtn = 0, sumTIssPc = 0;
      var sumBegCtn = 0, sumBegPc = 0;
      var sumTRetCtn = 0, sumTRetPc = 0;
      var sumSoldCtn = 0, sumSoldPc = 0;
      var sumExpectedVal = 0, sumPosVal = unmatchedPosVal;
      var cntAll = stockProducts.length;
      var cntActive = 0, cntDiff = 0, cntOk = 0, cntShort = 0, cntNeg = 0, cntPending = 0;

      stockProducts.forEach(function(p) {
        var sm = computeSkuStockMetrics(p);
        var pk = sm.pk;
        sumYRetCtn += Math.floor(sm.yRetPcs / pk); sumYRetPc += (sm.yRetPcs % pk);
        sumTIssCtn += Math.floor(sm.tIssPcs / pk); sumTIssPc += (sm.tIssPcs % pk);
        sumBegCtn += Math.floor(sm.begPcs / pk); sumBegPc += (sm.begPcs % pk);
        if (sm.hasTRet) {
          sumTRetCtn += Math.floor(sm.tRetPcs / pk); sumTRetPc += (sm.tRetPcs % pk);
          if (sm.stockSoldPcs > 0) {
            sumSoldCtn += Math.floor(sm.stockSoldPcs / pk);
            sumSoldPc += (sm.stockSoldPcs % pk);
            sumExpectedVal = round2(sumExpectedVal + sm.expectedBirr);
          } else if (sm.stockSoldPcs < 0) {
            cntNeg++;
          }
        }
        sumPosVal = round2(sumPosVal + sm.actualPosBirr);

        if (sm.isActive) cntActive++;
        if (sm.isPending) {
          cntPending++;
        } else if (sm.hasTRet && (sm.diffPcs !== 0 || sm.stockSoldPcs < 0)) {
          cntDiff++;
          if (sm.stockSoldPcs > 0 && sm.diffPcs < 0) cntShort++;
        } else {
          cntOk++;
        }
      });

      document.getElementById("stSumYRet").textContent = fmtSummaryCtnPc(sumYRetCtn, sumYRetPc);
      document.getElementById("stSumTIss").textContent = fmtSummaryCtnPc(sumTIssCtn, sumTIssPc);
      document.getElementById("stSumOpen").textContent = fmtSummaryCtnPc(sumBegCtn, sumBegPc);
      document.getElementById("stSumTRet").textContent = fmtSummaryCtnPc(sumTRetCtn, sumTRetPc);
      document.getElementById("stValExpected").textContent = fmt(sumExpectedVal);
      document.getElementById("stValPosSold").textContent = fmt(sumPosVal);

      var totalValDiff = round2(sumPosVal - sumExpectedVal);
      var varEl = document.getElementById("stValVariance");
      if (cntPending > 0 && cntDiff === 0 && sumExpectedVal === 0) {
        varEl.textContent = "Pending";
        varEl.style.color = "var(--muted)";
      } else if (Math.abs(totalValDiff) <= 0.05 && cntDiff === 0 && cntPending === 0) {
        varEl.innerHTML = uiIcon("check", "ui-ico-xs") + " 0.00";
        varEl.style.color = "var(--green)";
      } else if (totalValDiff < 0) {
        varEl.textContent = fmt(totalValDiff);
        varEl.style.color = "var(--red)";
      } else {
        varEl.textContent = "+" + fmt(totalValDiff);
        varEl.style.color = "var(--cyan)";
      }

      var matchLbl = document.getElementById("stMatchSummaryLbl");
      var soldSummaryLbl = document.getElementById("stSoldOutQtySummary");
      var barMatched = document.getElementById("stBarMatched");
      var barDiff = document.getElementById("stBarDiff");
      if (matchLbl) {
        matchLbl.innerHTML = cntOk + " / " + cntAll + " Matched"
          + (cntPending > 0 ? (" • " + cntPending + " Pending") : "")
          + (cntNeg > 0 ? (" • " + cntNeg + " Check T.Iss") : "")
          + (cntDiff > 0 ? (" • " + cntDiff + " Diff") : (cntPending === 0 ? (" " + uiIcon("check", "ui-ico-xs")) : ""));
      }
      if (soldSummaryLbl) {
        soldSummaryLbl.textContent = "Stock Sold: " + fmtSummaryCtnPc(sumSoldCtn, sumSoldPc);
      }
      var okPct = cntAll > 0 ? Math.round((cntOk / cntAll) * 100) : 100;
      var diffPct = cntAll > 0 ? Math.round((cntDiff / cntAll) * 100) : 0;
      if (barMatched) barMatched.style.width = okPct + "%";
      if (barDiff) barDiff.style.width = diffPct + "%";

      var elAll = document.getElementById("stCntAll");
      var elAct = document.getElementById("stCntActive");
      var elDf = document.getElementById("stCntDiff");
      var elOk = document.getElementById("stCntOk");
      if (elAll) elAll.textContent = cntAll;
      if (elAct) elAct.textContent = cntActive;
      if (elDf) elDf.textContent = cntDiff;
      if (elOk) elOk.textContent = cntOk;

      var addShortsBtn = document.getElementById("btnAddShortsToCart");
      if (addShortsBtn) {
        if (cntShort > 0) {
          addShortsBtn.style.display = "inline-flex";
          addShortsBtn.innerHTML = uiIcon("plus", "ui-ico-xs") + "<span>Short (" + cntShort + ")</span>" + uiIcon("arrowRight", "ui-ico-xs") + "<span>Cart</span>";
        } else {
          addShortsBtn.style.display = "none";
        }
      }
    }

    updateStockSummaryTotals();

    document.querySelectorAll("#stockFilterBar .hist-seg-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-sf") === State.stockFilter);
    });

    var stSearchInp = document.getElementById("inpStockSearch");
    var stQuery = (stSearchInp.value || "").toLowerCase().trim();
    var clearBtn = document.getElementById("btnClearStockSearch");
    if (clearBtn) clearBtn.style.display = stQuery ? "inline-flex" : "none";

    var stListEl = document.getElementById("stockSkuList");
    stListEl.innerHTML = "";

    var visibleProducts = stockProducts.filter(function(p) {
      if (stQuery && p.name.toLowerCase().indexOf(stQuery) === -1 && getProductCategory(p).toLowerCase().indexOf(stQuery) === -1) {
        return false;
      }
      var sm = computeSkuStockMetrics(p);
      if (State.stockFilter === "active" && !sm.isActive) return false;
      if (State.stockFilter === "diff" && (!sm.hasTRet || (sm.diffPcs === 0 && sm.stockSoldPcs >= 0))) return false;
      if (State.stockFilter === "matched" && (sm.isPending || sm.diffPcs !== 0 || sm.stockSoldPcs < 0)) return false;
      return true;
    });

    if (visibleProducts.length === 0) {
      stListEl.innerHTML = '<div class="empty-state">No matching stock items</div>';
      return;
    }

    visibleProducts.forEach(function(p, visIdx) {
      var sm = computeSkuStockMetrics(p);
      var pk = sm.pk;
      var entry = sm.entry;

      var card = document.createElement("div");
      card.className = "stock-sku-card";

      var head = document.createElement("div");
      head.className = "stock-sku-head";

      var leftTitleWrap = document.createElement("div");
      leftTitleWrap.style.cssText = "display:flex; align-items:center; gap:6px; min-width:0; flex:1;";

      var idxBadge = document.createElement("span");
      idxBadge.className = "rank-num";
      idxBadge.textContent = String(visIdx + 1);

      var metaCol = document.createElement("div");
      metaCol.className = "st-sku-meta-col";
      var titleSpan = document.createElement("span");
      titleSpan.className = "stock-sku-title";
      titleSpan.textContent = p.name;
      var subSpan = document.createElement("span");
      subSpan.className = "st-sku-sub";
      subSpan.textContent = pk + " pcs/cs • " + fmt(sm.ctnRate) + "/cs";
      metaCol.appendChild(titleSpan);
      metaCol.appendChild(subSpan);

      leftTitleWrap.appendChild(idxBadge);
      leftTitleWrap.appendChild(metaCol);

      var rightHeadWrap = document.createElement("div");
      rightHeadWrap.style.cssText = "display:flex; align-items:center; gap:5px; flex-shrink:0;";



      var syncOneBtn = document.createElement("button");
      syncOneBtn.type = "button";
      syncOneBtn.className = "btn-sync-single";
      syncOneBtn.style.display = "none";
      syncOneBtn.title = "Match T. Return to POS Sold";
      syncOneBtn.textContent = "Sync";
      syncOneBtn.onclick = function(ev) {
        ev.stopPropagation();
        var cur = computeSkuStockMetrics(p);
        var remPcs = Math.max(0, cur.begPcs - cur.posPcs);
        var writable = ensureWritableStockEntry(p);
        writable.tRet = piecesToCtnPcInput(remPcs, pk);
        var tretInp = card.querySelector('input[data-stock-field="tRet"]');
        if (tretInp) tretInp.value = writable.tRet;
        saveStorage();
        if (State.stockFilter !== "all") render();
        else {
          refreshCardLiveView();
          updateStockSummaryTotals();
          triggerPulseClass(card, "flash-ok");
        }
        notify("Synced " + p.name);
      };

      var statusTag = document.createElement("span");
      statusTag.className = "tag";

      rightHeadWrap.appendChild(syncOneBtn);
      rightHeadWrap.appendChild(statusTag);

      head.appendChild(leftTitleWrap);
      head.appendChild(rightHeadWrap);

      var inpGrid = document.createElement("div");
      inpGrid.className = "stock-inputs-row";

      var foot = document.createElement("div");
      foot.className = "stock-recon-foot";

      function refreshCardLiveView() {
        var cur = computeSkuStockMetrics(p);
        card.classList.remove("has-diff-short", "has-diff-over", "is-matched", "has-neg-sold", "is-pending");
        statusTag.style.cssText = "";
        var tretEl = card.querySelector('input[data-stock-field="tRet"]');
        if (tretEl) tretEl.classList.toggle("inp-tret-empty", !cur.hasTRet);

        syncOneBtn.style.display = ((cur.isPending || cur.diffPcs !== 0) && cur.begPcs >= cur.posPcs && cur.isActive) ? "inline-flex" : "none";
        if (cur.isPending) {
          card.classList.add("is-pending");
          statusTag.className = "tag tag-pending";
          statusTag.textContent = "Pending";
        } else if (cur.hasTRet && cur.stockSoldPcs < 0) {
          card.classList.add("has-neg-sold");
          statusTag.className = "tag t-cred";
          statusTag.textContent = "Check T.Iss";
        } else if (cur.hasTRet && cur.diffPcs < 0) {
          card.classList.add("has-diff-short");
          statusTag.className = "tag b-del";
          statusTag.textContent = "Short";
        } else if (cur.hasTRet && cur.diffPcs > 0) {
          card.classList.add("has-diff-over");
          statusTag.className = "tag t-bank";
          statusTag.textContent = "Extra";
        } else if (cur.isActive) {
          card.classList.add("is-matched");
          statusTag.className = "tag t-cash";
          statusTag.innerHTML = uiIcon("check", "ui-ico-xs") + " OK";
        } else {
          statusTag.className = "tag";
          statusTag.style.cssText = "background:var(--card-bg); color:var(--muted); border-color:var(--border-subtle);";
          statusTag.textContent = "Idle";
        }

        var stockSoldHtml = cur.hasTRet
          ? '<span class="st-foot-val" style="color:var(--primary);">' + formatPiecesBadge(cur.stockSoldPcs, pk) + '</span><span class="st-foot-sub">' + fmt(cur.expectedBirr) + '</span>'
          : '<span class="st-foot-val" style="color:var(--muted);">—</span><span class="st-foot-sub">Enter T.Ret</span>';

        var diffHtml = "";
        if (!cur.hasTRet) {
          diffHtml = '<span class="st-foot-val" style="color:var(--muted);">—</span><span class="st-foot-sub">Pending</span>';
        } else if (cur.stockSoldPcs < 0) {
          diffHtml = '<span class="st-foot-val" style="color:var(--warn);">Check</span><span class="st-foot-sub" style="color:var(--warn);">T.Iss &lt; T.Ret</span>';
        } else if (cur.diffPcs === 0) {
          diffHtml = '<span class="st-foot-val" style="color:var(--green); display:inline-flex; align-items:center; justify-content:center; gap:3px;">' + uiIcon("check", "ui-ico-xs") + '0</span><span class="st-foot-sub">Matched</span>';
        } else if (cur.diffPcs < 0) {
          diffHtml = '<span class="st-foot-val" style="color:var(--red);">' + formatPiecesBadge(cur.diffPcs, pk) + '</span><span class="st-foot-sub" style="color:var(--red);">' + fmt(cur.diffBirr) + '</span>';
        } else {
          diffHtml = '<span class="st-foot-val" style="color:var(--cyan);">+' + formatPiecesBadge(cur.diffPcs, pk) + '</span><span class="st-foot-sub" style="color:var(--cyan);">+' + fmt(cur.diffBirr) + '</span>';
        }

        foot.innerHTML = '<div class="st-foot-col">'
          + '<span class="st-foot-lbl">Beginning</span>'
          + '<span class="st-foot-val">' + formatPiecesBadge(cur.begPcs, pk) + '</span>'
          + '<span class="st-foot-sub">' + fmt(round2(cur.begPcs * cur.pcRate)) + '</span>'
          + '</div>'
          + '<div class="st-foot-col">'
          + '<span class="st-foot-lbl">Stock Sold</span>'
          + stockSoldHtml
          + '</div>'
          + '<div class="st-foot-col">'
          + '<span class="st-foot-lbl">POS Sold</span>'
          + '<span class="st-foot-val" style="color:var(--green);">' + formatPiecesBadge(cur.posPcs, pk) + '</span>'
          + '<span class="st-foot-sub">' + fmt(cur.actualPosBirr) + '</span>'
          + '</div>'
          + '<div class="st-foot-col">'
          + '<span class="st-foot-lbl">Diff</span>'
          + diffHtml
          + '</div>';
      }

      function makeStockInput(lblText, fieldKey, clsName) {
        var grp = document.createElement("div");
        grp.className = "st-inp-group";
        var isTRetField = (fieldKey === "tRet");
        var rawVal = entry[fieldKey];
        var isBlankTRet = isTRetField && (rawVal === undefined || rawVal === null || String(rawVal).trim() === "");
        var curPcs = isBlankTRet ? 0 : parseCtnPcToPieces(rawVal, pk);

        var lbl = document.createElement("div");
        lbl.className = "st-inp-lbl";
        lbl.style.justifyContent = "center";
        lbl.textContent = lblText;

        var inp = document.createElement("input");
        inp.type = "text";
        inp.setAttribute("inputmode", "decimal");
        inp.setAttribute("enterkeyhint", "next");
        inp.setAttribute("data-stock-pid", String(p.id));
        inp.setAttribute("data-stock-field", fieldKey);
        inp.className = "st-inp-box " + clsName + (isBlankTRet ? " inp-tret-empty" : "");
        inp.placeholder = isTRetField ? "—" : "0";
        inp.value = isBlankTRet ? "" : piecesToCtnPcInput(curPcs, pk);
        enforceSingleDecimalInput(inp, false);
        inp.onclick = function() { this.select(); };

        function syncFieldValue(rawStr, normalizeDisplay) {
          var writable = ensureWritableStockEntry(p);
          var trimmed = String(rawStr || "").trim();
          if (isTRetField && trimmed === "") {
            writable[fieldKey] = "";
            if (normalizeDisplay) inp.value = "";
            return;
          }
          var pks = parseCtnPcToPieces(trimmed, pk);
          writable[fieldKey] = piecesToCtnPcInput(pks, pk);
          if (normalizeDisplay) inp.value = writable[fieldKey];
        }

        inp.addEventListener("input", function() {
          syncFieldValue(this.value, false);
          debouncedSaveStorage(350);
          refreshCardLiveView();
          updateStockSummaryTotals();
        });

        inp.addEventListener("keydown", function(ev) {
          if (ev.key === "Enter" || ev.keyCode === 13 || ev.key === "ArrowDown" || ev.key === "ArrowUp") {
            var dir = (ev.key === "ArrowUp") ? -1 : 1;
            ev.preventDefault();
            this._enterHandled = true;
            syncFieldValue(this.value, true);
            saveStorage();
            refreshCardLiveView();
            updateStockSummaryTotals();

            var nextProd = visibleProducts[visIdx + dir];
            if (nextProd) {
              var nextInp = stListEl.querySelector('input[data-stock-pid="' + nextProd.id + '"][data-stock-field="' + fieldKey + '"]');
              if (nextInp) {
                nextInp.focus();
                nextInp.select();
                var nextCard = nextInp.closest(".stock-sku-card");
                if (nextCard && nextCard.scrollIntoView) {
                  nextCard.scrollIntoView({ block: "nearest", behavior: "smooth" });
                }
              }
            } else {
              this.blur();
              notify("Completed " + lblText);
            }
          }
        });

        inp.onchange = function() {
          if (this._enterHandled) {
            this._enterHandled = false;
            return;
          }
          syncFieldValue(this.value, true);
          saveStorage();
          if (State.stockFilter !== "all") {
            render();
          } else {
            refreshCardLiveView();
            updateStockSummaryTotals();
          }
        };

        grp.appendChild(lbl);
        grp.appendChild(inp);
        return grp;
      }

      inpGrid.appendChild(makeStockInput("Y. Return", "yRet", "inp-yret"));
      inpGrid.appendChild(makeStockInput("T. Issue", "tIss", "inp-tiss"));
      inpGrid.appendChild(makeStockInput("T. Return", "tRet", "inp-tret"));

      refreshCardLiveView();

      card.appendChild(head);
      card.appendChild(inpGrid);
      card.appendChild(foot);
      stListEl.appendChild(card);
    });
  }

