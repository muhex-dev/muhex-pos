  function bindNavDashboardAndHistoryEvents() {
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

  }

