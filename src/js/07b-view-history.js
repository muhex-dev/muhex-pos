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

