  /* ==========================================================================
     7. VIEW RENDERERS (MODULARIZED BY VIEW)
     ========================================================================== */
  function getProductBeginningPcsForDate(prod, activeDate) {
    if (!prod) return 0;
    var pk = Math.max(1, prod.pack || 1);
    var stockDate = (activeDate === "all") ? toDateKey(Date.now()) : activeDate;
    var dayMap = State.dailyStock[stockDate];
    if (dayMap && dayMap[prod.id]) {
      return parseCtnPcToPieces(dayMap[prod.id].yRet, pk) + parseCtnPcToPieces(dayMap[prod.id].tIss, pk);
    }
    var prevKey = findPreviousStockDateKey(stockDate);
    if (prevKey && State.dailyStock[prevKey] && State.dailyStock[prevKey][prod.id]) {
      return parseCtnPcToPieces(State.dailyStock[prevKey][prod.id].tRet, pk);
    }
    return 0;
  }

  function renderDashboardView(m, activeDate) {
    animateNumericRoll(document.getElementById("sumRev"), m.dayRev);
    animateNumericRoll(document.getElementById("sumCash"), m.dayCash);
    animateNumericRoll(document.getElementById("sumBank"), m.dayBank);
    animateNumericRoll(document.getElementById("sumCredit"), m.dayCredit);
    animateNumericRoll(document.getElementById("sumExpVal"), m.dayExp);
    animateNumericRoll(document.getElementById("sumNetCash"), round2(m.dayCash - m.dayExp));
    document.getElementById("sumOrderCountLbl").textContent = m.orderCount + (m.orderCount === 1 ? " Order" : " Orders");

    var totalCollected = round2(m.dayCash + m.dayBank);
    var avgOrder = m.orderCount > 0 ? round2(m.dayRev / m.orderCount) : 0;
    document.getElementById("kpiCollected").textContent = fmt(totalCollected);
    document.getElementById("kpiAvgOrder").textContent = fmt(avgOrder);

    var volParts = [];
    if (m.unitTotals.Ctn > 0 || m.unitTotals.Pc > 0) volParts.push(fmtSummaryCtnPc(m.unitTotals.Ctn || 0, m.unitTotals.Pc || 0));
    if (m.unitTotals.Cus > 0) volParts.push(fmt0(m.unitTotals.Cus) + "u");
    document.getElementById("kpiVolumeMoved").textContent = volParts.length > 0 ? volParts.join(" ") : "0";

    // Compute overall Beginning Stock value & sell-through % for visible products (single-day view only)
    var sellThruEl = document.getElementById("kpiSellThrough");
    if (sellThruEl) {
      if (activeDate === "all") {
        sellThruEl.textContent = "—";
      } else {
        var totalBegBirr = 0;
        var totalSoldSkuBirr = 0;
        State.products.forEach(function(p) {
          if (p.hidden) return;
          var begPcs = getProductBeginningPcsForDate(p, activeDate);
          if (begPcs > 0) totalBegBirr = round2(totalBegBirr + round2(begPcs * getPiecePrice(p)));
        });
        m.skuList.forEach(function(s) {
          if (!s.isCus) totalSoldSkuBirr = round2(totalSoldSkuBirr + s.rev);
        });
        if (totalBegBirr > 0) {
          var stPct = Math.min(100, Math.round((totalSoldSkuBirr / totalBegBirr) * 100));
          sellThruEl.textContent = stPct + "%";
        } else {
          sellThruEl.textContent = "—";
        }
      }
    }

    var totalAlloc = round2(m.dayCash + m.dayBank + m.dayCredit);
    var cPct = totalAlloc > 0 ? Math.round((m.dayCash / totalAlloc) * 100) : 100;
    var bPct = totalAlloc > 0 ? Math.round((m.dayBank / totalAlloc) * 100) : 0;
    var dPct = totalAlloc > 0 ? Math.max(0, 100 - cPct - bPct) : 0;
    document.getElementById("barSegCash").style.width = cPct + "%";
    document.getElementById("barSegBank").style.width = bPct + "%";
    document.getElementById("barSegDebt").style.width = dPct + "%";
    var settledPct = totalAlloc > 0 ? Math.round(((m.dayCash + m.dayBank) / totalAlloc) * 100) : 100;
    document.getElementById("dashPaidPctLbl").textContent = settledPct + "% Collected";

    var legC = document.getElementById("legCashPct");
    var legB = document.getElementById("legBankPct");
    var legD = document.getElementById("legDebtPct");
    if (legC) legC.textContent = "Cash " + cPct + "%";
    if (legB) legB.textContent = "Bank " + bPct + "%";
    if (legD) legD.textContent = "Debt " + dPct + "%";

    var subC = document.getElementById("subStatCash");
    var subB = document.getElementById("subStatBank");
    var subD = document.getElementById("subStatDebt");
    var subE = document.getElementById("subStatExp");
    if (subC) subC.textContent = m.paidCount + (m.paidCount === 1 ? " paid order" : " paid orders");
    if (subB) subB.textContent = m.bankCount + (m.bankCount === 1 ? " transfer" : " transfers");
    if (subD) subD.textContent = m.creditCount + (m.creditCount === 1 ? " unpaid" : " unpaid");
    if (subE) subE.textContent = m.expCount + (m.expCount === 1 ? " entry" : " entries");

    var targetWrap = document.getElementById("dashTargetWrap");
    var targetVal = (State.settings && State.settings.dailyTarget) ? round2(State.settings.dailyTarget) : 0;
    if (targetWrap) {
      if (targetVal > 0 && activeDate !== "all") {
        targetWrap.classList.add("visible");
        var tPct = Math.min(100, Math.round((m.dayRev / targetVal) * 100));
        var tLbl = document.getElementById("dashTargetLbl");
        var tPctEl = document.getElementById("dashTargetPct");
        var tFill = document.getElementById("dashTargetFill");
        if (tLbl) tLbl.textContent = "Target: " + fmt(m.dayRev) + " / " + fmt(targetVal);
        if (tPctEl) {
          tPctEl.innerHTML = tPct + "%" + (m.dayRev >= targetVal ? (" " + uiIcon("check", "ui-ico-xs")) : "");
          tPctEl.style.color = m.dayRev >= targetVal ? "var(--green)" : "var(--primary)";
        }
        if (tFill) {
          tFill.style.width = tPct + "%";
          tFill.classList.toggle("is-hit", m.dayRev >= targetVal);
        }
      } else {
        targetWrap.classList.remove("visible");
      }
    }

    var topProdEl = document.getElementById("dashTopProductsList");
    var skuBadge = document.getElementById("movedTotalSkuBadge");
    var toggleTopBtn = document.getElementById("btnToggleTopProducts");
    if (skuBadge) skuBadge.textContent = m.skuList.length;
    if (toggleTopBtn) {
      if (m.skuList.length > 5) {
        toggleTopBtn.style.display = "inline-flex";
        toggleTopBtn.innerHTML = State.dashShowAllProducts ? ('<span>Collapse</span>' + uiIcon("chevUp", "ui-ico-xs")) : ('<span>Show All (' + m.skuList.length + ')</span>' + uiIcon("chevDown", "ui-ico-xs"));
      } else {
        toggleTopBtn.style.display = "none";
      }
    }
    if (topProdEl) {
      if (m.skuList.length === 0) {
        topProdEl.innerHTML = '<div class="empty-state" style="padding:10px;">Empty</div>';
      } else {
        var limit = State.dashShowAllProducts ? m.skuList.length : 5;
        var displayedSkus = m.skuList.slice(0, limit);
        var listHtml = displayedSkus.map(function(s, idx) {
          var matchedP = (!s.isCus && s.prodId) ? State.products.find(function(x) { return x.id === s.prodId; }) : null;
          if (!matchedP && !s.isCus) {
            matchedP = State.products.find(function(x) { return x.name.toLowerCase() === s.name.toLowerCase(); });
          }
          var begPcs = matchedP ? getProductBeginningPcsForDate(matchedP, activeDate) : 0;
          var pk = matchedP ? Math.max(1, matchedP.pack || 1) : s.pack;
          var soldStr = s.isCus ? ("×" + fmt0(s.qty)) : (piecesToCtnPcInput(s.pcs, pk) + " cs.ps");
          var begStr = matchedP ? (piecesToCtnPcInput(begPcs, pk) + " cs.ps") : null;
          var remPcs = Math.max(0, begPcs - s.pcs);
          var remStr = matchedP ? (piecesToCtnPcInput(remPcs, pk) + " cs.ps") : null;
          var barPct = (matchedP && begPcs > 0) ? Math.min(100, Math.round((s.pcs / begPcs) * 100)) : 100;

          var metaHtml = "";
          if (matchedP) {
            metaHtml = '<div class="dash-rank-meta">'
              + '<span class="beg-stock-pill">Beg ' + escHtml(begStr) + '</span>'
              + '<span style="color:var(--green); font-weight:800;">Sold ' + escHtml(soldStr) + '</span>'
              + '<span style="color:var(--muted); font-weight:800;">Rem ' + escHtml(remStr) + '</span>'
              + '</div>';
          }

          return '<div class="dash-rank-item">'
            + '<div class="dash-rank-row" style="grid-template-columns: 18px minmax(0, 1fr) auto;">'
            + '<span class="rank-num">' + (idx + 1) + "</span>"
            + '<span class="r-item-name">' + escHtml(s.name) + "</span>"
            + '<span class="r-item-qty">' + escHtml(soldStr) + "</span>"
            + "</div>"
            + metaHtml
            + '<div class="rank-bar-bg" style="height:5px;"><div class="rank-bar-fill" style="width:' + barPct + '%; background:var(--green-grad);"></div></div>'
            + "</div>";
        }).join("");
        if (m.skuList.length > 5) {
          var remCount = m.skuList.length - 5;
          listHtml += '<button type="button" class="btn-expand-top-prods" id="btnInlineExpandTopProds">'
            + (State.dashShowAllProducts ? ('<span>Show Top 5 Only</span>' + uiIcon("chevUp", "ui-ico-xs")) : ('<span>View All ' + m.skuList.length + ' Products (+' + remCount + ' more)</span>' + uiIcon("chevDown", "ui-ico-xs")))
            + "</button>";
        }
        topProdEl.innerHTML = listHtml;
        var inlineBtn = document.getElementById("btnInlineExpandTopProds");
        if (inlineBtn) {
          inlineBtn.onclick = function() {
            State.dashShowAllProducts = !State.dashShowAllProducts;
            render();
          };
        }
      }
    }

    var debtShopsEl = document.getElementById("dashDebtShopsList");
    if (debtShopsEl) {
      if (m.debtList.length === 0) {
        debtShopsEl.innerHTML = '<div class="empty-state" style="padding:10px; color:var(--green); display:flex; align-items:center; justify-content:center; gap:5px;">' + uiIcon("check", "ui-ico-sm") + '<span>Settled</span></div>';
      } else {
        debtShopsEl.innerHTML = m.debtList.map(function(d) {
          var phone = extractPhoneFromShop(d.shop);
          var callHtml = phone
            ? ('<a class="shop-call-btn" href="tel:' + escHtml(phone) + '" aria-label="Call ' + escHtml(d.shop) + '" title="Call ' + escHtml(phone) + '">' + PHONE_CALL_SVG + "</a>")
            : "";
          return '<div class="dash-rank-item" style="cursor:pointer;" data-shop="' + escHtml(d.shop) + '">'
            + '<div class="dash-rank-row' + (phone ? " has-call" : "") + '">'
            + '<span class="rank-num" style="background:var(--warn-soft); color:var(--warn);">!</span>'
            + '<span class="r-item-name">' + escHtml(d.shop) + "</span>"
            + '<span class="tag t-cred">' + d.count + "</span>"
            + '<span class="r-item-tot" style="color:var(--warn);">' + fmt(d.debt) + "</span>"
            + callHtml
            + "</div></div>";
        }).join("");
      }
    }

    var notesEl = document.getElementById("dashNotesList");
    var notesBadge = document.getElementById("dashNotesCountBadge");
    var filterBar = document.getElementById("noteFilterBar");
    var clearDoneBtn = document.getElementById("btnClearDoneNotes");
    if (notesEl) {
      var todayKey = toDateKey(Date.now());
      var collectedNotes = [];
      var seenIds = {};
      if (activeDate === "all") {
        Object.keys(State.dailyNotes || {}).sort().reverse().forEach(function(dk) {
          (State.dailyNotes[dk] || []).forEach(function(n) {
            if (seenIds[n.id]) return;
            seenIds[n.id] = true;
            collectedNotes.push({ dateKey: dk, note: n, carried: false });
          });
        });
      } else {
        (State.dailyNotes[activeDate] || []).forEach(function(n) {
          seenIds[n.id] = true;
          collectedNotes.push({ dateKey: activeDate, note: n, carried: false });
        });
        // Carry forward pinned open reminders from earlier dates when viewing Today
        if (activeDate === todayKey) {
          Object.keys(State.dailyNotes || {}).sort().reverse().forEach(function(dk) {
            if (dk === todayKey) return;
            (State.dailyNotes[dk] || []).forEach(function(n) {
              if (n.pinned && !n.done && !seenIds[n.id]) {
                seenIds[n.id] = true;
                collectedNotes.push({ dateKey: dk, note: n, carried: true });
              }
            });
          });
        }
      }

      collectedNotes.sort(function(a, b) {
        if (!!a.note.done !== !!b.note.done) return a.note.done ? 1 : -1;
        if (!!a.note.pinned !== !!b.note.pinned) return a.note.pinned ? -1 : 1;
        if (!!a.note.urgent !== !!b.note.urgent) return a.note.urgent ? -1 : 1;
        if (a.note.dueTime && b.note.dueTime && a.note.dueTime !== b.note.dueTime) {
          return a.note.dueTime < b.note.dueTime ? -1 : 1;
        }
        return (b.note.ts || 0) - (a.note.ts || 0);
      });

      var openCount = collectedNotes.filter(function(w) { return !w.note.done; }).length;
      var doneCount = collectedNotes.length - openCount;
      if (notesBadge) notesBadge.textContent = openCount > 0 ? (openCount + " open") : String(collectedNotes.length);
      if (filterBar) filterBar.classList.toggle("visible", collectedNotes.length > 0);
      if (clearDoneBtn) clearDoneBtn.style.display = doneCount > 0 ? "inline-flex" : "none";
      document.querySelectorAll("#noteFilterTabs .note-filter-tab").forEach(function(b) {
        b.classList.toggle("active", b.getAttribute("data-nf") === State.noteFilter);
      });

      var visibleNotes = collectedNotes.filter(function(w) {
        if (State.noteFilter === "open") return !w.note.done;
        if (State.noteFilter === "done") return !!w.note.done;
        return true;
      });

      notesEl.innerHTML = "";
      if (visibleNotes.length === 0) {
        notesEl.innerHTML = '<div class="empty-state" style="padding:10px;">' + (collectedNotes.length === 0 ? "No notes yet" : "No matching notes") + '</div>';
      } else {
        visibleNotes.forEach(function(wrap) {
          var n = wrap.note;
          var dk = wrap.dateKey;
          var row = document.createElement("div");
          row.className = "dash-note-item" + (n.done ? " is-done" : "");

          var chk = document.createElement("button");
          chk.type = "button";
          chk.className = "note-check-btn" + (n.done ? " checked" : "");
          chk.setAttribute("aria-label", n.done ? "Mark open" : "Mark done");
          chk.innerHTML = n.done ? uiIcon("check", "ui-ico-xs") : "";
          chk.onclick = function() {
            n.done = !n.done;
            saveStorage();
            render();
          };

          var textWrap = document.createElement("div");
          textWrap.className = "note-text-wrap";

          var bodySpan = document.createElement("span");
          bodySpan.className = "note-text-body";
          bodySpan.textContent = n.text;
          bodySpan.title = "Tap to edit";
          bodySpan.onclick = function() {
            if (textWrap.querySelector("input")) return;
            var editInp = document.createElement("input");
            editInp.type = "text";
            editInp.className = "note-inline-edit";
            editInp.value = n.text;
            var commitEdit = function() {
              var nextTxt = (editInp.value || "").trim();
              if (nextTxt && nextTxt !== n.text) {
                n.text = nextTxt;
                saveStorage();
                notify("Note Updated");
              }
              render();
            };
            editInp.onblur = commitEdit;
            editInp.onkeydown = function(ev) {
              if (ev.key === "Enter") { ev.preventDefault(); editInp.blur(); }
              else if (ev.key === "Escape") { editInp.onblur = null; render(); }
            };
            bodySpan.replaceWith(editInp);
            editInp.focus();
            editInp.select();
          };

          var timeLbl = (activeDate === "all" || wrap.carried) ? formatDateKeyLabel(dk) : toRealDate(n.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          var metaSpan = document.createElement("span");
          metaSpan.className = "note-text-meta";
          metaSpan.textContent = (n.pinned ? "Pinned • " : "") + timeLbl;

          textWrap.appendChild(bodySpan);
          textWrap.appendChild(metaSpan);

          var acts = document.createElement("div");
          acts.className = "note-row-acts";

          var pinBtn = document.createElement("button");
          pinBtn.type = "button";
          pinBtn.className = "note-pin-btn" + (n.pinned ? " pinned" : "");
          pinBtn.title = n.pinned ? "Unpin" : "Pin reminder";
          pinBtn.setAttribute("aria-label", n.pinned ? "Unpin note" : "Pin note");
          pinBtn.innerHTML = uiIcon("pin", "ui-ico-sm");
          pinBtn.onclick = function() {
            n.pinned = !n.pinned;
            saveStorage();
            render();
            haptic(8);
          };

          var delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "note-del-btn";
          delBtn.setAttribute("aria-label", "Delete note");
          delBtn.innerHTML = uiIcon("x", "ui-ico-xs");
          delBtn.onclick = function() {
            var removeIt = function() {
              State.dailyNotes[dk] = (State.dailyNotes[dk] || []).filter(function(x) { return x.id !== n.id; });
              if (State.dailyNotes[dk].length === 0) delete State.dailyNotes[dk];
              saveStorage();
              render();
              notify("Note Removed");
            };
            if (n.pinned || n.urgent) {
              requireConfirmation(this, "Del?", removeIt);
            } else {
              removeIt();
            }
          };

          acts.appendChild(pinBtn);
          acts.appendChild(delBtn);

          row.appendChild(chk);
          row.appendChild(textWrap);
          row.appendChild(acts);
          notesEl.appendChild(row);
        });
      }
    }
  }

  function renderHistoryView(m) {
    var hList = document.getElementById("historyList");
    hList.innerHTML = "";

    document.getElementById("cntAll").textContent = m.feed.length;
    document.getElementById("cntPaid").textContent = m.paidCount;
    document.getElementById("cntBank").textContent = m.bankCount;
    document.getElementById("cntCredit").textContent = m.creditCount;
    document.getElementById("cntExp").textContent = m.expCount;

    document.querySelectorAll("#histFilterBar .hist-seg-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-hf") === State.histFilter);
    });

    var hSearchInp = document.getElementById("inpHistSearch");
    var hQuery = (hSearchInp.value || "").toLowerCase().trim();
    document.getElementById("btnClearHistSearch").style.display = hQuery ? "inline-flex" : "none";

    var filteredFeed = m.feed.filter(function(item) {
      if (State.histFilter === "paid" && (item.type !== "order" || round2(item.data.credit) > 0.009)) return false;
      if (State.histFilter === "bank" && (item.type !== "order" || round2(item.data.transfer) <= 0.009)) return false;
      if (State.histFilter === "credit" && (item.type !== "order" || round2(item.data.credit) <= 0.009)) return false;
      if (State.histFilter === "expenses" && item.type !== "expense") return false;

      if (hQuery) {
        if (item.type === "expense") {
          var exStr = (item.data.category + " " + (item.data.desc || "")).toLowerCase();
          return exStr.indexOf(hQuery) !== -1;
        }
        var r = item.data;
        var itemNames = (r.items || []).map(function(i) { return i.name; }).join(" ");
        var ordStr = (r.shop + " " + (r.bankRef || "") + " " + itemNames).toLowerCase();
        return ordStr.indexOf(hQuery) !== -1;
      }
      return true;
    });

    var fSales = 0, fDebt = 0;
    filteredFeed.forEach(function(it) {
      if (it.type === "order") {
        fSales = round2(fSales + round2(it.data.grand));
        fDebt = round2(fDebt + round2(it.data.credit));
      }
    });
    document.getElementById("histSumCount").textContent = filteredFeed.length;
    document.getElementById("histSumSales").textContent = fmt(fSales);
    document.getElementById("histSumDebt").textContent = fmt(fDebt);

    if (filteredFeed.length === 0) {
      hList.innerHTML = '<div class="empty-state">No records found</div>';
      return;
    }

    var pageLimit = Math.max(40, State.histPageLimit || 40);
    var visibleFeed = filteredFeed.slice(0, pageLimit);

    visibleFeed.forEach(function(item) {
      var box = document.createElement("div");
      box.className = "receipt-box";
      var prettyTime = formatShortDate(item.time, true);

      if (item.type === "expense") {
        var ex = item.data;
        var head = document.createElement("div");
        head.className = "receipt-head";
        head.style.borderBottom = "none";
        head.innerHTML = "<div class='receipt-meta-left'>"
          + "<span class='receipt-status-dot dot-exp'></span>"
          + "<div class='receipt-title-stack'>"
          + "<div class='receipt-shop-title'>" + escHtml(ex.category) + (ex.desc ? " <span style='font-weight:600; color:var(--muted); font-size:11.5px;'>• " + escHtml(ex.desc) + "</span>" : "") + "</div>"
          + "<div class='receipt-date-pill'>" + escHtml(prettyTime) + "</div>"
          + "</div></div>";

        var rightActs = document.createElement("div");
        rightActs.className = "row-auto";
        rightActs.innerHTML = "<span style='font-size:13px; font-weight:800; color:var(--red); margin-right:4px; font-variant-numeric:tabular-nums;'>−" + fmt(ex.amount) + "</span>";

        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "receipt-act-btn is-rm";
        delBtn.setAttribute("aria-label", "Delete expense");
        delBtn.innerHTML = uiIcon("x", "ui-ico-xs");
        delBtn.onclick = function() {
          requireConfirmation(this, "Del?", function() {
            saveSafetySnapshot("Delete Expense");
            State.expenses = State.expenses.filter(function(x) { return x.id !== ex.id; });
            saveStorage();
            render();
            notify("Deleted");
          });
        };
        rightActs.appendChild(delBtn);
        head.appendChild(rightActs);
        box.appendChild(head);
        hList.appendChild(box);
      } else {
        var rec = item.data;
        var hasDebt = round2(rec.credit) > 0.009;
        var headOrd = document.createElement("div");
        headOrd.className = "receipt-head";

        var metaLeft = document.createElement("div");
        metaLeft.className = "receipt-meta-left";
        metaLeft.innerHTML = "<span class='receipt-status-dot " + (hasDebt ? "dot-credit" : "dot-paid") + "'></span>"
          + "<div class='receipt-title-stack'>"
          + "<div class='receipt-shop-title'>" + escHtml(rec.shop) + "</div>"
          + "<div class='receipt-date-pill'>" + escHtml(prettyTime) + (rec.items && rec.items.length ? (" • " + rec.items.length + (rec.items.length === 1 ? " item" : " items")) : "") + (rec.bankRef ? " • " + escHtml(rec.bankRef) : "") + "</div>"
          + "</div>";

        metaLeft.querySelector(".receipt-shop-title").onclick = function() {
          if (rec.shop && rec.shop !== "Walk-in") {
            document.getElementById("inpHistSearch").value = rec.shop;
            render();
          }
        };

        var acts = document.createElement("div");
        acts.className = "row-auto";

        var btnCopyRec = document.createElement("button");
        btnCopyRec.type = "button";
        btnCopyRec.className = "receipt-act-btn";
        btnCopyRec.setAttribute("aria-label", "Copy receipt");
        btnCopyRec.innerHTML = uiIcon("copy", "ui-ico-sm");
        btnCopyRec.onclick = function() {
          var lines = [rec.shop + " (" + prettyTime + ")"];
          (rec.items || []).forEach(function(ln) {
            var isCsPs = String(ln.key || "").indexOf("_csps") !== -1 || ln.csps !== undefined;
            var qLabel = isCsPs ? (" " + (ln.csps !== undefined ? ln.csps : ln.qty) + " cs.ps") : (" ×" + fmt0(ln.qty));
            lines.push("• " + ln.name + qLabel + " = " + fmt(ln.total));
          });
          var curLbl = (State.settings && State.settings.currency) ? State.settings.currency : "ETB";
          lines.push("Total: " + curLbl + " " + fmt(rec.grand));
          if (rec.cash > 0) lines.push("Cash: " + fmt(rec.cash));
          if (rec.transfer > 0) lines.push("Bank: " + fmt(rec.transfer) + (rec.bankRef ? " (" + rec.bankRef + ")" : ""));
          if (rec.credit > 0) lines.push("Debt: " + fmt(rec.credit));
          if (State.settings && State.settings.receiptFooter) lines.push(State.settings.receiptFooter);
          copyTextUniversal(lines.join("\n"), function() { notify("Copied"); });
        };

        var btnRe = document.createElement("button");
        btnRe.type = "button";
        btnRe.className = "receipt-act-btn";
        btnRe.textContent = "Edit";
        btnRe.onclick = function() {
          var loadOrderIntoPos = function() {
            State.cart = normalizeCartItems(JSON.parse(JSON.stringify(rec.items || [])));
            document.getElementById("inpShop").value = (rec.shop === "Walk-in") ? "" : rec.shop;
            document.getElementById("editOrderId").value = String(rec.id);
            document.getElementById("inpBankRef").value = rec.bankRef || "";
            var loadedPays = Array.isArray(rec.payments) && rec.payments.length > 0 ? JSON.parse(JSON.stringify(rec.payments)) : [];
            if (loadedPays.length === 0) {
              if (round2(rec.cash) > 0.009) loadedPays.push({ id: generateUid(), type: "Cash", amount: round2(rec.cash) });
              if (round2(rec.transfer) > 0.009) loadedPays.push({ id: generateUid(), type: "Transfer", amount: round2(rec.transfer) });
            }
            State.currentPayments = loadedPays;
            saveDraftStorage();
            togglePayDrawer(true);
            switchView("pos");
          };
          if (State.cart.length > 0 && document.getElementById("editOrderId").value !== String(rec.id)) {
            requireConfirmation(this, "Replace?", loadOrderIntoPos);
          } else {
            loadOrderIntoPos();
          }
        };

        var btnRm = document.createElement("button");
        btnRm.type = "button";
        btnRm.className = "receipt-act-btn is-rm";
        btnRm.setAttribute("aria-label", "Delete order");
        btnRm.innerHTML = uiIcon("x", "ui-ico-xs");
        btnRm.onclick = function() {
          requireConfirmation(this, "Del?", function() {
            saveSafetySnapshot("Delete Order");
            State.history = State.history.filter(function(x) { return x.id !== rec.id; });
            if (document.getElementById("editOrderId").value === String(rec.id)) clearOrderState();
            saveStorage();
            render();
            notify("Deleted");
          });
        };

        var shopPhone = extractPhoneFromShop(rec.shop);
        if (shopPhone) {
          var btnCallRec = document.createElement("a");
          btnCallRec.className = "receipt-act-btn is-call";
          btnCallRec.href = "tel:" + shopPhone;
          btnCallRec.setAttribute("aria-label", "Call " + rec.shop);
          btnCallRec.title = "Call " + shopPhone;
          btnCallRec.innerHTML = PHONE_CALL_SVG;
          btnCallRec.onclick = function(ev) { ev.stopPropagation(); };
          acts.appendChild(btnCallRec);
        }
        acts.appendChild(btnCopyRec);
        acts.appendChild(btnRe);
        acts.appendChild(btnRm);
        headOrd.appendChild(metaLeft);
        headOrd.appendChild(acts);
        box.appendChild(headOrd);

        if (rec.items && rec.items.length > 0) {
          var itemsWrap = document.createElement("div");
          itemsWrap.className = "receipt-items-table";
          var hasMore = rec.items.length > 4;
          var extraRows = [];
          rec.items.forEach(function(ln, idx) {
            var lRow = document.createElement("div");
            lRow.className = "receipt-row-grid";
            var isCsPs = String(ln.key || "").indexOf("_csps") !== -1 || ln.csps !== undefined;
            var qText = isCsPs ? (String(ln.csps !== undefined ? ln.csps : ln.qty) + " cs.ps") : ("×" + fmt0(ln.qty));
            lRow.innerHTML = "<span class='r-item-name'>" + escHtml(ln.name) + "</span>"
              + "<span class='r-item-qty'>" + escHtml(qText) + "</span>"
              + "<span class='r-item-tot'>" + fmt(ln.total) + "</span>";
            if (hasMore && idx >= 3) {
              lRow.style.display = "none";
              extraRows.push(lRow);
            }
            itemsWrap.appendChild(lRow);
          });
          box.appendChild(itemsWrap);
          if (hasMore) {
            var moreBtn = document.createElement("button");
            moreBtn.type = "button";
            moreBtn.className = "receipt-more-btn";
            var expanded = false;
            moreBtn.textContent = "Show " + extraRows.length + " more items";
            moreBtn.onclick = function() {
              expanded = !expanded;
              extraRows.forEach(function(rEl) { rEl.style.display = expanded ? "grid" : "none"; });
              moreBtn.textContent = expanded ? "Show fewer" : ("Show " + extraRows.length + " more items");
            };
            box.appendChild(moreBtn);
          }
        }

        var foot = document.createElement("div");
        foot.className = "receipt-foot";
        var tags = document.createElement("div");
        tags.className = "receipt-tags-wrap";
        if (round2(rec.cash) > 0.009) tags.innerHTML += "<span class='tag t-cash'>Cash: " + fmt(rec.cash) + "</span>";
        if (round2(rec.transfer) > 0.009) tags.innerHTML += "<span class='tag t-bank'>Bank: " + fmt(rec.transfer) + "</span>";
        if (round2(rec.credit) > 0.009) tags.innerHTML += "<span class='tag t-cred'>Debt: " + fmt(rec.credit) + "</span>";

        var grandBlock = document.createElement("div");
        grandBlock.className = "receipt-grand-block";
        grandBlock.innerHTML = "<span class='receipt-grand-lbl'>Total</span><span class='receipt-grand-pill'>" + fmt(rec.grand) + "</span>";

        foot.appendChild(tags);
        foot.appendChild(grandBlock);
        box.appendChild(foot);

        if (hasDebt) {
          var settleBar = document.createElement("div");
          settleBar.className = "debt-settle-bar";
          var sLbl = document.createElement("span");
          sLbl.className = "debt-settle-lbl";
          sLbl.textContent = "Settle";
          var sInp = document.createElement("input");
          sInp.type = "number";
          sInp.step = "any";
          sInp.min = "0";
          sInp.value = round2(rec.credit);
          enforceSingleDecimalInput(sInp, false);

          var settleFn = function(modeType) {
            var payVal = sanitizePositiveNumber(sInp.value, 2);
            if (payVal <= 0) return notify("Invalid Amount");
            var actualPay = Math.min(payVal, round2(rec.credit));
            if (modeType === "Cash") rec.cash = round2(round2(rec.cash) + actualPay);
            else rec.transfer = round2(round2(rec.transfer) + actualPay);
            rec.credit = round2(Math.max(0, round2(rec.credit) - actualPay));
            if (!Array.isArray(rec.payments)) rec.payments = [];
            rec.payments.push({ id: generateUid(), type: modeType, amount: actualPay, settledAt: formatShortDate(new Date(), true), settledDateKey: toDateKey(Date.now()) });
            saveStorage();
            render();
            notify(rec.credit <= 0.009 ? "Settled" : "Updated");
          };
          var bCash = document.createElement("button");
          bCash.className = "btn-mini b-pay";
          bCash.textContent = "+ Cash";
          bCash.onclick = function() { requireConfirmation(this, "Cash?", function() { settleFn("Cash"); }); };
          var bBank = document.createElement("button");
          bBank.className = "btn-mini b-edit";
          bBank.textContent = "+ Bank";
          bBank.onclick = function() { requireConfirmation(this, "Bank?", function() { settleFn("Transfer"); }); };
          settleBar.appendChild(sLbl);
          settleBar.appendChild(sInp);
          settleBar.appendChild(bCash);
          settleBar.appendChild(bBank);
          box.appendChild(settleBar);
        }

        hList.appendChild(box);
      }
    });

    if (filteredFeed.length > visibleFeed.length) {
      var remaining = filteredFeed.length - visibleFeed.length;
      var loadMoreBtn = document.createElement("button");
      loadMoreBtn.type = "button";
      loadMoreBtn.className = "btn-expand-top-prods";
      loadMoreBtn.style.marginTop = "4px";
      loadMoreBtn.style.marginBottom = "8px";
      loadMoreBtn.textContent = "Load More (" + remaining + " remaining)";
      loadMoreBtn.onclick = function() {
        State.histPageLimit = pageLimit + 40;
        render();
      };
      hList.appendChild(loadMoreBtn);
    }
  }

  function scrollReorderedRowIntoView(prodId) {
    setTimeout(function() {
      var row = document.querySelector('#catalogList [data-reorder-id="' + prodId + '"]');
      if (row && row.scrollIntoView) {
        row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }, 10);
  }

  function moveProductToTarget(draggedId, targetId) {
    if (draggedId === targetId) return;
    var fromIdx = -1, toIdx = -1;
    State.products.forEach(function(p, i) {
      if (p.id === draggedId) fromIdx = i;
      if (p.id === targetId) toIdx = i;
    });
    if (fromIdx === -1 || toIdx === -1) return;
    var moved = State.products.splice(fromIdx, 1)[0];
    State.products.splice(toIdx, 0, moved);
    saveStorage();
    render();
  }

  function startAutoScrollLoop(containerEl, speed) {
    containerEl._autoScrollSpeed = speed;
    if (containerEl._autoScrollRaf) return;
    var outerView = containerEl.closest(".view");
    var tick = function() {
      var sp = containerEl._autoScrollSpeed || 0;
      if (!sp) {
        containerEl._autoScrollRaf = null;
        return;
      }
      var prevTop = containerEl.scrollTop;
      containerEl.scrollTop += sp;
      if (outerView && containerEl.scrollTop === prevTop) {
        outerView.scrollTop += sp;
      }
      containerEl._autoScrollRaf = requestAnimationFrame(tick);
    };
    containerEl._autoScrollRaf = requestAnimationFrame(tick);
  }

  function stopAutoScrollLoop(containerEl) {
    containerEl._autoScrollSpeed = 0;
    if (containerEl._autoScrollRaf) {
      cancelAnimationFrame(containerEl._autoScrollRaf);
      containerEl._autoScrollRaf = null;
    }
  }

  function computeEdgeScrollSpeed(containerEl, clientY) {
    var rect = containerEl.getBoundingClientRect();
    var zone = 56;
    if (clientY < rect.top + zone) {
      var ratioUp = Math.min(1, Math.max(0.25, (rect.top + zone - clientY) / zone));
      return -Math.round(4 + ratioUp * 12);
    }
    if (clientY > rect.bottom - zone) {
      var ratioDown = Math.min(1, Math.max(0.25, (clientY - (rect.bottom - zone)) / zone));
      return Math.round(4 + ratioDown * 12);
    }
    return 0;
  }

  function attachReorderHandlers(rowEl, handleEl, prodId, containerEl, itemSelector) {
    rowEl.setAttribute("data-reorder-id", String(prodId));
    handleEl.addEventListener("mousedown", function() {
      rowEl.setAttribute("draggable", "true");
    });
    handleEl.addEventListener("mouseup", function() {
      rowEl.removeAttribute("draggable");
    });
    rowEl.addEventListener("dragstart", function(e) {
      rowEl.classList.add("reorder-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", String(prodId)); } catch (err) {}
      }
      containerEl._dragProdId = prodId;
    });
    rowEl.addEventListener("dragend", function() {
      stopAutoScrollLoop(containerEl);
      rowEl.removeAttribute("draggable");
      rowEl.classList.remove("reorder-dragging");
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.remove("reorder-drop-target");
      });
      containerEl._dragProdId = null;
    });
    rowEl.addEventListener("dragover", function(e) {
      if (!containerEl._dragProdId) return;
      e.preventDefault();
      var speed = computeEdgeScrollSpeed(containerEl, e.clientY);
      if (speed !== 0) startAutoScrollLoop(containerEl, speed);
      else stopAutoScrollLoop(containerEl);
      if (containerEl._dragProdId !== prodId) rowEl.classList.add("reorder-drop-target");
    });
    rowEl.addEventListener("dragleave", function() {
      rowEl.classList.remove("reorder-drop-target");
    });
    rowEl.addEventListener("drop", function(e) {
      e.preventDefault();
      stopAutoScrollLoop(containerEl);
      rowEl.classList.remove("reorder-drop-target");
      var draggedId = containerEl._dragProdId;
      containerEl._dragProdId = null;
      if (draggedId && draggedId !== prodId) {
        moveProductToTarget(draggedId, prodId);
        scrollReorderedRowIntoView(draggedId);
      }
    });

    // Touch drag support with continuous simultaneous auto-scroll
    handleEl.addEventListener("touchstart", function(e) {
      if (!e.touches || e.touches.length !== 1) return;
      containerEl._touchDragId = prodId;
      rowEl.classList.add("reorder-dragging");
    }, { passive: true });

    handleEl.addEventListener("touchmove", function(e) {
      if (!containerEl._touchDragId || !e.touches || e.touches.length !== 1) return;
      e.preventDefault();
      var touch = e.touches[0];
      var speed = computeEdgeScrollSpeed(containerEl, touch.clientY);
      if (speed !== 0) startAutoScrollLoop(containerEl, speed);
      else stopAutoScrollLoop(containerEl);
      var targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
      var overCard = targetEl ? targetEl.closest(itemSelector) : null;
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.toggle("reorder-drop-target", el === overCard && Number(el.getAttribute("data-reorder-id")) !== prodId);
      });
      containerEl._touchOverCard = overCard;
    }, { passive: false });

    handleEl.addEventListener("touchend", function() {
      stopAutoScrollLoop(containerEl);
      var draggedId = containerEl._touchDragId;
      var overCard = containerEl._touchOverCard;
      containerEl._touchDragId = null;
      containerEl._touchOverCard = null;
      rowEl.classList.remove("reorder-dragging");
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.remove("reorder-drop-target");
      });
      if (draggedId && overCard) {
        var targetId = Number(overCard.getAttribute("data-reorder-id"));
        if (targetId && targetId !== draggedId) {
          moveProductToTarget(draggedId, targetId);
          scrollReorderedRowIntoView(draggedId);
        }
      }
    });

    handleEl.addEventListener("touchcancel", function() {
      stopAutoScrollLoop(containerEl);
      containerEl._touchDragId = null;
      containerEl._touchOverCard = null;
      rowEl.classList.remove("reorder-dragging");
    });
  }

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

  function renderPosView(totals) {
    var posGrid = document.getElementById("posGrid");
    var isList = State.posLayout === "list";
    posGrid.classList.toggle("is-list-mode", isList);
    var layBtn = document.getElementById("posLayoutToggle");
    if (layBtn) {
      layBtn.innerHTML = uiIcon(isList ? "grid" : "list", "ui-ico-lg");
      layBtn.title = isList ? "Switch to Cards" : "Switch to List";
    }
    var q = (document.getElementById("inpFilter").value || "").toLowerCase();

    var filteredProducts = State.products.filter(function(p) {
      if (p.hidden) return false;
      var pCat = getProductCategory(p).toLowerCase();
      if (State.activeCategory !== "all" && pCat !== State.activeCategory.toLowerCase()) return false;
      if (q && p.name.toLowerCase().indexOf(q) === -1 && pCat.indexOf(q) === -1) return false;
      return true;
    });

    var currentTarget = getActiveTarget();
    var listSig = (isList ? "list" : "grid") + "::" + filteredProducts.map(function(p) { return p.id + ":" + p.name; }).join("|");
    var canPatchInPlace = filteredProducts.length > 0
      && posGrid.getAttribute("data-pos-sig") === listSig
      && posGrid.querySelectorAll(".pos-item").length === filteredProducts.length;

    if (canPatchInPlace) {
      filteredProducts.forEach(function(p) {
        var card = posGrid.querySelector('.pos-item[data-pid="' + p.id + '"]');
        if (!card) return;
        var u = getUnitRate(p);
        var pk = Math.max(1, p.pack || 1);
        var existingCart = findProductCartItem(p);
        var inCartPcs = existingCart ? getCartItemPieces(existingCart, p) : 0;
        var inCartCsPs = inCartPcs > 0 ? piecesToCtnPcInput(inCartPcs, pk) : "0";
        var uMode = p.unit || "ctn";
        var unitCode = uMode === "pc" ? "PS" : (uMode === "doz" ? "DOZ" : "CS");
        var isTarget = currentTarget && currentTarget.mode === "product" && currentTarget.prod.id === p.id;

        card.classList.toggle("selected", inCartPcs > 0);
        card.classList.toggle("active-target", !!isTarget);

        var top = card.querySelector(".pos-top-row");
        var qBadge = top ? top.querySelector(".pos-qty-badge") : null;
        if (inCartPcs > 0) {
          if (!qBadge && top) {
            qBadge = document.createElement("span");
            qBadge.className = "pos-qty-badge";
            top.appendChild(qBadge);
            qBadge.textContent = inCartCsPs;
            if (!isReducedMotion()) triggerPulseClass(qBadge, "badge-pop");
          } else if (qBadge && qBadge.textContent !== inCartCsPs) {
            qBadge.textContent = inCartCsPs;
            if (!isReducedMotion()) triggerPulseClass(qBadge, "badge-pop");
          }
        } else if (qBadge && qBadge.parentNode) {
          qBadge.parentNode.removeChild(qBadge);
        }

        var rateEl = card.querySelector(".pos-rate");
        var newRateTxt = fmt(u.rate);
        if (rateEl && rateEl.textContent !== newRateTxt) rateEl.textContent = newRateTxt;

        var unitLbl = card.querySelector(".unit-cycle-btn span");
        if (unitLbl && unitLbl.textContent !== unitCode) unitLbl.textContent = unitCode;
      });
    } else {
      posGrid.innerHTML = "";
      posGrid.setAttribute("data-pos-sig", listSig);
      if (filteredProducts.length === 0) {
        posGrid.innerHTML = '<div class="empty-state" style="grid-column: span 2;">Empty</div>';
      }

      var posFrag = document.createDocumentFragment();
      filteredProducts.forEach(function(p) {
        var u = getUnitRate(p);
        var pk = Math.max(1, p.pack || 1);
        var key = getProductCartKey(p);
        var existingCart = findProductCartItem(p);
        var inCartPcs = existingCart ? getCartItemPieces(existingCart, p) : 0;
        var inCartCsPs = inCartPcs > 0 ? piecesToCtnPcInput(inCartPcs, pk) : "0";

        var uMode = p.unit || "ctn";
        var unitCode = uMode === "pc" ? "PS" : (uMode === "doz" ? "DOZ" : "CS");
        var isTarget = currentTarget && currentTarget.mode === "product" && currentTarget.prod.id === p.id;
        var card = document.createElement("div");
        card.className = "pos-item" + (inCartPcs > 0 ? " selected" : "") + (isTarget ? " active-target" : "");
        card.setAttribute("data-pid", String(p.id));

        card.onclick = function() {
          var liveProd = State.products.find(function(x) { return x.id === p.id; }) || p;
          var liveKey = getProductCartKey(liveProd);
          var wasAlreadyTarget = (State.activeProdId === liveProd.id && (!State.activeCartKey || State.activeCartKey.indexOf("cus_") !== 0));
          State.activeProdId = liveProd.id;
          State.activeCartKey = liveKey;
          if (wasAlreadyTarget) {
            adjustCartItem(liveProd, 1);
          } else {
            render();
          }
        };

        var top = document.createElement("div");
        top.className = "pos-top-row";
        var title = document.createElement("div");
        title.className = "pos-name";
        title.textContent = p.name;
        top.appendChild(title);

        if (inCartPcs > 0) {
          var qBadge = document.createElement("span");
          qBadge.className = "pos-qty-badge";
          qBadge.textContent = inCartCsPs;
          top.appendChild(qBadge);
        }

        var mid = document.createElement("div");
        mid.className = "pos-mid-row";

        var rate = document.createElement("div");
        rate.className = "pos-rate";
        rate.textContent = fmt(u.rate);

        var unitBtn = document.createElement("button");
        unitBtn.type = "button";
        unitBtn.className = "unit-cycle-btn";
        unitBtn.innerHTML = '<span>' + escHtml(unitCode) + '</span>' + uiIcon("swap", "ui-ico-xs");
        unitBtn.onclick = function(ev) {
          ev.stopPropagation();
          var liveProd = State.products.find(function(x) { return x.id === p.id; }) || p;
          State.activeProdId = liveProd.id;
          var cur = liveProd.unit || "ctn";
          liveProd.unit = (cur === "ctn") ? "pc" : (cur === "pc" ? "doz" : "ctn");
          State.activeCartKey = getProductCartKey(liveProd);
          saveStorage();
          render();
        };

        var mainCol = document.createElement("div");
        mainCol.className = "pos-item-main";
        mainCol.appendChild(top);

        mid.appendChild(rate);
        mid.appendChild(unitBtn);
        card.appendChild(mainCol);
        card.appendChild(mid);
        posFrag.appendChild(card);
      });
      posGrid.appendChild(posFrag);
    }

    updateUniversalBar();

    var pillsWrap = document.getElementById("orderUnitPills");
    if (pillsWrap) {
      if (State.cart.length === 0) {
        pillsWrap.innerHTML = "";
      } else {
        var totalCs = 0, totalPs = 0, totalCus = 0;
        State.cart.forEach(function(c) {
          var isCus = String(c.key || "").indexOf("cus_") === 0;
          if (isCus) {
            totalCus = round4(totalCus + c.qty);
          } else {
            var pId = parseFloat(String(c.key || "").split("_")[0]);
            var prod = State.products.find(function(x) { return x.id === pId; });
            var pk = prod ? Math.max(1, prod.pack || 1) : 1;
            var pcs = getCartItemPieces(c, prod);
            totalCs += Math.floor(pcs / pk);
            totalPs += (pcs % pk);
          }
        });
        var pillParts = [];
        if (totalCs > 0 || totalPs > 0) pillParts.push('<span class="u-summary-pill">' + fmtSummaryCtnPc(totalCs, totalPs) + "</span>");
        if (totalCus > 0) pillParts.push('<span class="u-summary-pill">' + fmt0(totalCus) + " Cus</span>");
        pillsWrap.innerHTML = pillParts.join("");
      }
    }

    var rList = document.getElementById("receiptList");
    rList.innerHTML = "";
    if (State.cart.length === 0) {
      rList.innerHTML = '<div class="empty-state">Empty Cart</div>';
    } else {
      var cartFrag = document.createDocumentFragment();
      State.cart.forEach(function(item) {
        var row = document.createElement("div");
        var isRowActive = (State.activeCartKey === item.key);
        var isJustAdded = (_lastAnimatedCartKey && _lastAnimatedCartKey === item.key);
        row.className = "order-item-card" + (isRowActive ? " active-target" : "") + (isJustAdded ? " cart-row-new" : "");

        row.onclick = function() {
          State.activeCartKey = item.key;
          if (item.key && item.key.indexOf("_") !== -1 && item.key.indexOf("cus_") !== 0) {
            var parts = item.key.split("_");
            var pId = parseFloat(parts[0]);
            var matchedProd = State.products.find(function(x) { return x.id === pId; });
            if (matchedProd) State.activeProdId = matchedProd.id;
          }
          render();
        };

        var isCusItem = String(item.key || "").indexOf("cus_") === 0;
        var matchedP = !isCusItem ? State.products.find(function(x) { return String(x.id) === String(item.key || "").split("_")[0]; }) : null;
        var cleanTitle = isCusItem ? item.name : String(item.name).replace(/\s*\[(Ctn|Pc|Doz)\]$/i, "").trim();
        var unitBadgeTxt = isCusItem ? "CUS" : "CS.PS";
        var tagClass = isCusItem ? "is-cus" : "is-ctn";

        var tagBox = document.createElement("span");
        tagBox.className = "unit-tag-box " + tagClass;
        tagBox.textContent = unitBadgeTxt;

        var nameEl = document.createElement("div");
        nameEl.className = "li-name";
        nameEl.textContent = cleanTitle;

        var qtyPill = document.createElement("div");
        qtyPill.className = "li-qty-pill";
        if (isCusItem) {
          qtyPill.textContent = "×" + fmt0(item.qty);
        } else {
          var pk = matchedP ? Math.max(1, matchedP.pack || 1) : 1;
          var pcs = getCartItemPieces(item, matchedP);
          qtyPill.textContent = piecesToCtnPcInput(pcs, pk);
        }

        var right = document.createElement("div");
        right.className = "order-item-right";

        var tot = document.createElement("strong");
        tot.className = "li-tot";
        tot.textContent = fmt(item.total);

        var bRm = document.createElement("button");
        bRm.type = "button";
        bRm.className = "btn-li-remove";
        bRm.setAttribute("aria-label", "Remove item");
        bRm.innerHTML = uiIcon("x", "ui-ico-xs");
        bRm.onclick = function(ev) {
          ev.stopPropagation();
          requireConfirmation(this, "✕?", function() {
            State.cart = State.cart.filter(function(x) { return x.id !== item.id; });
            if (State.cart.length === 0) document.getElementById("editOrderId").value = "";
            saveDraftStorage();
            render();
          });
        };

        right.appendChild(tot);
        right.appendChild(bRm);
        row.appendChild(tagBox);
        row.appendChild(nameEl);
        row.appendChild(qtyPill);
        row.appendChild(right);
        cartFrag.appendChild(row);
      });
      rList.appendChild(cartFrag);
    }

    _lastAnimatedCartKey = null;
    var grandEl = document.getElementById("outGrand");
    var nextGrandStr = fmt(totals.grand);
    grandEl.textContent = nextGrandStr;
    if (_lastGrandStr && _lastGrandStr !== nextGrandStr) {
      triggerPulseClass(grandEl, "total-pop");
    }
    _lastGrandStr = nextGrandStr;
    updatePaymentDisplay();
  }

  function renderCatalogView() {
    updateSafetyStatusUI();
    var cList = document.getElementById("catalogList");
    var cBadge = document.getElementById("catalogCountBadge");
    var catSearch = (document.getElementById("inpCatalogSearch").value || "").toLowerCase().trim();
    var clearCatBtn = document.getElementById("btnClearCatalogSearch");
    if (clearCatBtn) clearCatBtn.style.display = catSearch ? "inline-flex" : "none";
    stopAutoScrollLoop(cList);
    cList.innerHTML = "";

    var visibleCatalog = State.products.filter(function(p) {
      if (!catSearch) return true;
      var cName = getProductCategory(p).toLowerCase();
      return p.name.toLowerCase().indexOf(catSearch) !== -1 || cName.indexOf(catSearch) !== -1;
    });

    var hiddenCount = State.products.filter(function(p) { return p.hidden; }).length;
    if (cBadge) cBadge.textContent = hiddenCount > 0 ? (visibleCatalog.length + " (" + hiddenCount + " hidden)") : String(visibleCatalog.length);

    if (visibleCatalog.length === 0) {
      cList.innerHTML = '<div class="empty-state">Empty</div>';
      return;
    }

    visibleCatalog.forEach(function(p, visIdx) {
      var pk = Math.max(1, p.pack || 1);
      var pcRate = getPiecePrice(p);
      var ctnRate = round2(pcRate * pk);
      var catName = getProductCategory(p);
      var row = document.createElement("div");
      row.className = "catalog-row" + (p.hidden ? " is-hidden-sku" : "");

      var leftWrap = document.createElement("div");
      leftWrap.style.cssText = "display:flex; align-items:center; gap:7px; min-width:0;";

      var dragHandle = document.createElement("span");
      dragHandle.className = "drag-handle-ico";
      dragHandle.title = "Drag to reorder";
      dragHandle.innerHTML = uiIcon("grip", "ui-ico-md");

      var infoDiv = document.createElement("div");
      infoDiv.style.minWidth = "0";
      infoDiv.innerHTML = "<div style='display:flex; align-items:center; gap:6px; flex-wrap:wrap;'><span style='font-weight:800; font-size:12.5px;'>" + escHtml(p.name) + "</span>" + (catName ? "<span class='tag t-bank' style='font-size:9px; padding:1px 5px;'>" + escHtml(catName) + "</span>" : "") + (p.hidden ? "<span class='tag t-cred' style='font-size:9px; padding:1px 5px;'>Hidden</span>" : "") + "</div><div style='font-size:11px; color:var(--muted); margin-top:2px; font-variant-numeric:tabular-nums;'><strong>" + fmt(pcRate) + "/pc</strong> • " + fmt(ctnRate) + "/ctn (" + pk + ")</div>";

      leftWrap.appendChild(dragHandle);
      leftWrap.appendChild(infoDiv);
      row.appendChild(leftWrap);

      attachReorderHandlers(row, dragHandle, p.id, cList, ".catalog-row");

      var acts = document.createElement("div");
      acts.className = "row-auto";

      var bEye = document.createElement("button");
      bEye.type = "button";
      bEye.className = "btn-eye-toggle" + (p.hidden ? " is-hidden" : "");
      bEye.title = p.hidden ? "Unhide item" : "Hide out-of-stock item";
      bEye.innerHTML = p.hidden
        ? '<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      bEye.onclick = function() {
        p.hidden = !p.hidden;
        saveStorage();
        render();
        notify(p.hidden ? "Hidden from POS & Stock" : "Visible in POS & Stock");
      };

      acts.appendChild(bEye);
      var bEdit = document.createElement("button");
      bEdit.type = "button";
      bEdit.className = "btn-mini b-edit";
      bEdit.textContent = "Edit";
      bEdit.onclick = function() {
        document.getElementById("skuName").value = p.name;
        document.getElementById("skuCategory").value = catName;
        document.getElementById("skuPrice").value = round4(pcRate);
        document.getElementById("skuPack").value = pk;
        document.getElementById("editSkuId").value = p.id;
        document.getElementById("lblSkuForm").textContent = "Edit Product";
        document.getElementById("btnCancelSkuEdit").style.display = "inline-flex";
        document.getElementById("view-products").scrollTo(0, 0);
      };
      var bDel = document.createElement("button");
      bDel.type = "button";
      bDel.className = "btn-mini b-del";
      bDel.setAttribute("aria-label", "Delete product");
      bDel.innerHTML = uiIcon("x", "ui-ico-xs");
      bDel.onclick = function() {
        requireConfirmation(this, "Del?", function() {
          saveSafetySnapshot("Delete SKU");
          State.products = State.products.filter(function(x) { return x.id !== p.id; });
          State.cart = State.cart.filter(function(cItem) { return String(cItem.key || "").indexOf(String(p.id) + "_") !== 0; });
          if (State.activeProdId === p.id) State.activeProdId = State.products[0] ? State.products[0].id : null;
          saveStorage();
          render();
          notify("Deleted");
        });
      };
      acts.appendChild(bEdit);
      acts.appendChild(bDel);
      row.appendChild(acts);
      cList.appendChild(row);
    });
  }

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

