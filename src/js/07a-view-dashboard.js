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
    renderBankSmsCard(m, activeDate);
  }

  function renderBankSmsCard(m, activeDate) {
    var period = State.smsPeriod || "day";
    var sm = computeBankSmsMetrics(activeDate, period);
    var badgeEl = document.getElementById("dashSmsCountBadge");
    var periodLbl = document.getElementById("smsPeriodLabel");
    var credEl = document.getElementById("smsTotalCredits");
    var credSub = document.getElementById("smsCountCredits");
    var debEl = document.getElementById("smsTotalDebits");
    var debSub = document.getElementById("smsCountDebits");
    var netEl = document.getElementById("smsTotalNet");
    var netSub = document.getElementById("smsCountNet");
    var netPill = document.getElementById("smsNetPill");
    var bankListEl = document.getElementById("smsBankBreakdown");
    var toggleMsgBtn = document.getElementById("btnToggleSmsMessages");
    var msgsWrap = document.getElementById("smsMessagesWrap");
    var listEl = document.getElementById("dashSmsList");
    var showAllBtn = document.getElementById("btnToggleAllSms");

    if (badgeEl) badgeEl.textContent = String(sm.totalCount);
    if (periodLbl) periodLbl.textContent = sm.periodLabel;
    document.querySelectorAll("#smsPeriodTabs .sms-period-btn").forEach(function(btn) {
      btn.classList.toggle("active", btn.getAttribute("data-sp") === period);
    });

    if (credEl) credEl.textContent = "+" + fmt(sm.creditTotal);
    if (credSub) credSub.textContent = sm.creditCount + " in";
    if (debEl) debEl.textContent = "−" + fmt(sm.debitTotal);
    if (debSub) debSub.textContent = sm.debitCount + " out";
    if (netEl) {
      var netPos = sm.netTotal >= 0;
      netEl.textContent = (netPos ? "+" : "−") + fmt(Math.abs(sm.netTotal));
      netEl.style.color = netPos ? "var(--primary)" : "var(--red)";
      if (netPill) netPill.classList.toggle("is-neg", !netPos);
    }
    if (netSub) netSub.textContent = sm.totalCount + (sm.totalCount === 1 ? " msg" : " msgs");

    if (bankListEl) {
      if (sm.bankList.length > 0) {
        bankListEl.style.display = "flex";
        bankListEl.innerHTML = sm.bankList.map(function(b) {
          var isPos = b.netTotal >= 0;
          var netStr = (isPos ? "+" : "−") + fmt(Math.abs(b.netTotal));
          return '<div class="sms-bank-card">' +
            '<div class="sms-bank-card-top">' +
              '<div class="sms-row-top">' +
                '<span class="sms-bank-tag">' + escHtml(b.bank) + '</span>' +
                '<span class="sms-bank-cnt">' + b.count + (b.count === 1 ? " msg" : " msgs") + '</span>' +
              '</div>' +
              '<span class="sms-bank-net ' + (isPos ? "is-pos" : "is-neg") + '">Net ' + netStr + '</span>' +
            '</div>' +
            '<div class="sms-bank-card-sub">' +
              '<span class="sms-b-cr">+' + fmt(b.creditTotal) + ' <small>(' + b.creditCount + ' CR)</small></span>' +
              '<span class="sms-b-dr">−' + fmt(b.debitTotal) + ' <small>(' + b.debitCount + ' DR)</small></span>' +
            '</div>' +
          '</div>';
        }).join("");
      } else {
        bankListEl.style.display = "none";
        bankListEl.innerHTML = "";
      }
    }

    var starredSec = document.getElementById("smsStarredSection");
    var starredBadge = document.getElementById("smsStarredCountBadge");
    var starredEl = document.getElementById("dashSmsStarredList");
    if (starredSec && starredEl) {
      if (sm.starredCount > 0) {
        starredSec.style.display = "block";
        if (starredBadge) starredBadge.textContent = String(sm.starredCount);
        starredEl.innerHTML = sm.starredList.map(function(item) {
          return buildSmsRowHtml(item, true);
        }).join("");
      } else {
        starredSec.style.display = "none";
        starredEl.innerHTML = "";
      }
    }

    var scanBtn = document.getElementById("btnSmsScanInbox");
    var permBar = document.getElementById("smsPermBar");
    var hasNativeSms = !!(window.AndroidBridge && typeof window.AndroidBridge.scanBankInbox === "function");
    var hasPerm = hasNativeSms && (typeof window.AndroidBridge.hasSmsPermission !== "function" || window.AndroidBridge.hasSmsPermission());
    if (scanBtn) scanBtn.style.display = (hasNativeSms && hasPerm) ? "inline-flex" : "none";
    if (permBar) permBar.style.display = (hasNativeSms && !hasPerm) ? "flex" : "none";

    var expanded = !!State.smsExpanded;
    if (toggleMsgBtn) {
      if (sm.totalCount > 0) {
        toggleMsgBtn.style.display = "flex";
        toggleMsgBtn.innerHTML = '<span>' + (expanded ? "Hide Messages" : ("Show Messages (" + sm.totalCount + ")")) + '</span>' + uiIcon(expanded ? "chevUp" : "chevDown", "ui-ico-xs");
      } else {
        toggleMsgBtn.style.display = "none";
      }
    }
    if (msgsWrap) msgsWrap.style.display = (expanded && sm.totalCount > 0) ? "block" : "none";

    var filterBarEl = document.getElementById("smsFilterBar");
    if (filterBarEl) filterBarEl.classList.toggle("visible", expanded && sm.totalCount > 0);
    document.querySelectorAll("#smsFilterTabs .note-filter-tab").forEach(function(tab) {
      tab.classList.toggle("active", tab.getAttribute("data-sf") === (State.smsFilter || "all"));
    });

    if (!listEl) return;
    if (sm.totalCount === 0) {
      listEl.innerHTML = "";
      return;
    }

    var filtered = sm.list.filter(function(item) {
      if (State.smsFilter === "credit") return item.dir === "credit";
      if (State.smsFilter === "debit") return item.dir === "debit";
      if (State.smsFilter === "starred") return !!item.starred;
      return true;
    });

    if (showAllBtn) {
      if (filtered.length > 5) {
        showAllBtn.style.display = "inline-flex";
        showAllBtn.textContent = State.smsShowAll ? "Collapse" : ("Show All (" + filtered.length + ")");
      } else {
        showAllBtn.style.display = "none";
      }
    }

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="sms-empty">No ' + escHtml(State.smsFilter) + ' messages in this period.</div>';
      return;
    }

    var visible = State.smsShowAll ? filtered : filtered.slice(0, 5);
    listEl.innerHTML = visible.map(function(item) {
      return buildSmsRowHtml(item, period !== "day");
    }).join("");
  }

  function buildSmsRowHtml(item, showDate) {
    var isCred = item.dir === "credit";
    var sign = isCred ? "+" : "−";
    var title = item.party || (isCred ? "Incoming Deposit" : "Outgoing Transfer");
    var metaParts = [];
    if (item.ref) metaParts.push(item.ref);
    if (showDate) metaParts.push(formatDateKeyLabel(item.dateKey));
    if (item.time) metaParts.push(item.time);
    if (metaParts.length === 0) metaParts.push(isCred ? "Credit" : "Debit");
    var isEditing = State.smsEditingNoteId === item.id;
    var hasNote = !!(item.note && item.note.length > 0);
    var noteHtml = "";
    if (isEditing) {
      noteHtml = '<div class="sms-note-editor" data-sms-editor="' + item.id + '">' +
        '<input type="text" class="sms-note-input" data-sms-note-inp="' + item.id + '" maxlength="160" value="' + escHtml(item.note || "") + '" placeholder="Add a note for this transaction…" aria-label="Transaction note">' +
        '<button type="button" class="btn-mini b-pay" data-sms-note-save="' + item.id + '" style="height:30px; padding:0 9px; font-size:10.5px;">Save</button>' +
        '<button type="button" class="btn-mini b-edit" data-sms-note-cancel="' + item.id + '" style="height:30px; padding:0 8px; font-size:10.5px;">Cancel</button>' +
      '</div>';
    } else if (hasNote) {
      noteHtml = '<div class="sms-note-pill" data-sms-note="' + item.id + '" title="Tap to edit note">' + escHtml(item.note) + '</div>';
    }
    return '<div class="sms-row' + (item.starred ? " is-starred" : "") + '">' +
      '<div class="sms-row-line1">' +
        '<div class="sms-row-left">' +
          '<span class="sms-bank-tag">' + escHtml(item.bank) + '</span>' +
          '<span class="sms-party">' + escHtml(title) + '</span>' +
        '</div>' +
        '<span class="sms-amt ' + (isCred ? "is-credit" : "is-debit") + '">' + sign + fmt(item.amount) + '</span>' +
      '</div>' +
      '<div class="sms-row-line2">' +
        '<div class="sms-meta">' + escHtml(metaParts.join(" • ")) + '</div>' +
        '<div class="sms-row-right">' +
          '<button type="button" class="sms-ico-btn is-star' + (item.starred ? " active" : "") + '" data-sms-star="' + item.id + '" aria-label="' + (item.starred ? "Unstar transaction" : "Star transaction") + '" title="' + (item.starred ? "Unstar" : "Star") + '">' + uiIcon("star", "ui-ico-xs") + '</button>' +
          '<button type="button" class="sms-ico-btn is-note' + (hasNote || isEditing ? " active" : "") + '" data-sms-note="' + item.id + '" aria-label="' + (hasNote ? "Edit note" : "Add note") + '" title="' + (hasNote ? "Edit note" : "Add note") + '">' + uiIcon("note", "ui-ico-xs") + '</button>' +
          '<button type="button" class="sms-ico-btn is-del" data-sms-del="' + item.id + '" aria-label="Delete SMS record" title="Delete">' + uiIcon("x", "ui-ico-xs") + '</button>' +
        '</div>' +
      '</div>' +
      noteHtml +
    '</div>';
  }

