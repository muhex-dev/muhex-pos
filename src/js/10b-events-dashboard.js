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
      if (State.history.length === 0 && State.expenses.length === 0 && Object.keys(State.dailyStock).length === 0 && Object.keys(State.dailyNotes).length === 0 && (State.bankSms || []).length === 0) return;
      requireConfirmation(this, "Wipe All?", function() {
        saveSafetySnapshot("Before Reset");
        State.history = [];
        State.expenses = [];
        State.dailyStock = {};
        State.dailyNotes = {};
        State.bankSms = [];
        clearOrderState();
        saveStorage();
        render();
        notify("Logs Reset");
      });
    };

    // Bank SMS (Deposits & Credits) card handlers
    var _smsPreviewItems = [];
    function renderSmsPreview() {
      var wrap = document.getElementById("smsPreviewWrap");
      var listEl = document.getElementById("smsPreviewList");
      var sumEl = document.getElementById("lblSmsPreviewSummary");
      var saveBtn = document.getElementById("btnSmsSaveParsed");
      if (!wrap || !listEl) return;
      if (_smsPreviewItems.length === 0) {
        wrap.style.display = "none";
        listEl.innerHTML = "";
        return;
      }
      var fresh = _smsPreviewItems.filter(function(x) { return !x.duplicate; });
      var dups = _smsPreviewItems.length - fresh.length;
      wrap.style.display = "block";
      if (sumEl) sumEl.textContent = fresh.length + " new" + (dups > 0 ? (" • " + dups + " duplicate") : "");
      if (saveBtn) {
        saveBtn.textContent = "Save (" + fresh.length + ")";
        saveBtn.disabled = fresh.length === 0;
      }
      listEl.innerHTML = _smsPreviewItems.map(function(item, idx) {
        var isCred = item.dir === "credit";
        var title = item.party || (isCred ? "Deposit" : "Transfer Out");
        var meta = [item.dateKey, item.ref].filter(Boolean).join(" • ");
        return '<div class="sms-preview-row' + (item.duplicate ? " is-dup" : "") + '">' +
          '<div style="min-width:0; flex:1;">' +
            '<div class="sms-row-top">' +
              '<span class="sms-bank-tag">' + escHtml(item.bank) + '</span>' +
              '<span class="sms-party">' + escHtml(title) + '</span>' +
              (item.duplicate ? '<span class="tag t-debt">Duplicate</span>' : '') +
            '</div>' +
            '<div class="sms-meta">' + escHtml(meta || item.dateKey) + '</div>' +
          '</div>' +
          '<div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">' +
            '<button type="button" class="sms-dir-toggle ' + (isCred ? "is-credit" : "is-debit") + '" data-sms-flip="' + idx + '" title="Tap to toggle Credit/Debit">' + (isCred ? "+CR" : "−DR") + '</button>' +
            '<span class="sms-amt ' + (isCred ? "is-credit" : "is-debit") + '">' + fmt(item.amount) + '</span>' +
          '</div>' +
        '</div>';
      }).join("");
    }

    document.getElementById("btnToggleSmsDrawer").onclick = function() {
      var dr = document.getElementById("smsPasteDrawer");
      var open = dr.style.display === "none";
      dr.style.display = open ? "block" : "none";
      this.textContent = open ? "Close" : "+ Paste SMS";
      if (open) document.getElementById("inpSmsRawText").focus();
    };

    document.getElementById("btnSmsClearPaste").onclick = function() {
      document.getElementById("inpSmsRawText").value = "";
      _smsPreviewItems = [];
      renderSmsPreview();
    };

    document.getElementById("btnSmsParsePreview").onclick = function() {
      var raw = String(document.getElementById("inpSmsRawText").value || "").trim();
      if (!raw) return notify("Paste SMS First");
      var activeDate = syncDateSelectors();
      var fallbackDate = activeDate === "all" ? toDateKey(Date.now()) : activeDate;
      _smsPreviewItems = parseBankSmsBatch(raw, fallbackDate);
      if (_smsPreviewItems.length === 0) {
        renderSmsPreview();
        return notify("No Amounts Found");
      }
      renderSmsPreview();
    };

    document.getElementById("smsPreviewList").onclick = function(e) {
      var btn = e.target.closest("[data-sms-flip]");
      if (!btn) return;
      var idx = parseInt(btn.getAttribute("data-sms-flip"), 10);
      var item = _smsPreviewItems[idx];
      if (!item) return;
      item.dir = item.dir === "credit" ? "debit" : "credit";
      item.dedupeKey = computeSmsDedupeKey(item);
      renderSmsPreview();
    };

    document.getElementById("btnSmsSaveParsed").onclick = function() {
      var fresh = _smsPreviewItems.filter(function(x) { return !x.duplicate; });
      if (fresh.length === 0) return notify("No New SMS");
      var added = 0;
      var newList = fresh.map(function(x) {
        added++;
        return {
          id: generateUid(),
          bank: x.bank,
          dir: x.dir,
          amount: x.amount,
          ref: x.ref,
          party: x.party,
          dateKey: x.dateKey,
          time: x.time,
          raw: x.raw,
          dedupeKey: x.dedupeKey,
          ts: Date.now()
        };
      });
      State.bankSms = sanitizeBankSms(newList.concat(State.bankSms || []));
      _smsPreviewItems = [];
      document.getElementById("inpSmsRawText").value = "";
      document.getElementById("smsPasteDrawer").style.display = "none";
      document.getElementById("btnToggleSmsDrawer").textContent = "+ Paste SMS";
      renderSmsPreview();
      saveStorage();
      render();
      fireSuccessBurst(added + " SMS Saved");
      notify(added + (added === 1 ? " SMS Added" : " SMS Added"));
    };

    document.getElementById("smsPeriodTabs").onclick = function(e) {
      var btn = e.target.closest("[data-sp]");
      if (!btn) return;
      State.smsPeriod = btn.getAttribute("data-sp") || "day";
      State.smsShowAll = false;
      render();
    };

    document.getElementById("btnToggleSmsMessages").onclick = function() {
      State.smsExpanded = !State.smsExpanded;
      render();
    };

    document.getElementById("smsFilterTabs").onclick = function(e) {
      var tab = e.target.closest("[data-sf]");
      if (!tab) return;
      State.smsFilter = tab.getAttribute("data-sf") || "all";
      State.smsShowAll = false;
      render();
    };

    document.getElementById("btnToggleAllSms").onclick = function() {
      State.smsShowAll = !State.smsShowAll;
      render();
    };

    function saveSmsNote(id, container) {
      var inp = container ? container.querySelector('[data-sms-note-inp="' + id + '"]') : document.querySelector('[data-sms-note-inp="' + id + '"]');
      var nextNote = inp ? String(inp.value || "").trim().slice(0, 160) : "";
      var found = (State.bankSms || []).find(function(item) { return item.id === id; });
      if (found) found.note = nextNote;
      State.smsEditingNoteId = null;
      saveStorage();
      render();
      notify(nextNote ? "Note Saved" : "Note Cleared");
    }

    document.getElementById("dashSmsCard").addEventListener("click", function(e) {
      var starBtn = e.target.closest("[data-sms-star]");
      if (starBtn) {
        var starId = Number(starBtn.getAttribute("data-sms-star"));
        var sItem = (State.bankSms || []).find(function(item) { return item.id === starId; });
        if (!sItem) return;
        sItem.starred = !sItem.starred;
        haptic(8);
        saveStorage();
        render();
        notify(sItem.starred ? "Starred" : "Unstarred");
        return;
      }

      var noteBtn = e.target.closest("[data-sms-note]");
      if (noteBtn) {
        var noteId = Number(noteBtn.getAttribute("data-sms-note"));
        State.smsEditingNoteId = (State.smsEditingNoteId === noteId) ? null : noteId;
        render();
        if (State.smsEditingNoteId === noteId) {
          var rowContainer = noteBtn.closest(".sms-list") || document.getElementById("dashSmsCard");
          var inpFocus = rowContainer ? rowContainer.querySelector('[data-sms-note-inp="' + noteId + '"]') : null;
          if (inpFocus) {
            inpFocus.focus();
            try { inpFocus.setSelectionRange(inpFocus.value.length, inpFocus.value.length); } catch (err) {}
          }
        }
        return;
      }

      var saveNoteBtn = e.target.closest("[data-sms-note-save]");
      if (saveNoteBtn) {
        var saveId = Number(saveNoteBtn.getAttribute("data-sms-note-save"));
        saveSmsNote(saveId, saveNoteBtn.closest("[data-sms-editor]"));
        return;
      }

      var cancelNoteBtn = e.target.closest("[data-sms-note-cancel]");
      if (cancelNoteBtn) {
        State.smsEditingNoteId = null;
        render();
        return;
      }

      var delBtn = e.target.closest("[data-sms-del]");
      if (delBtn) {
        var delId = Number(delBtn.getAttribute("data-sms-del"));
        State.bankSms = (State.bankSms || []).filter(function(item) { return item.id !== delId; });
        if (State.smsEditingNoteId === delId) State.smsEditingNoteId = null;
        saveStorage();
        render();
        notify("SMS Removed");
      }
    });

    document.getElementById("dashSmsCard").addEventListener("keydown", function(e) {
      var inp = e.target && e.target.closest ? e.target.closest("[data-sms-note-inp]") : null;
      if (!inp) return;
      if (e.key === "Enter") {
        e.preventDefault();
        saveSmsNote(Number(inp.getAttribute("data-sms-note-inp")), inp.closest("[data-sms-editor]"));
      } else if (e.key === "Escape") {
        e.preventDefault();
        State.smsEditingNoteId = null;
        render();
      }
    });

    function ingestNativeSmsItems(items) {
      if (!Array.isArray(items) || items.length === 0) return 0;
      var existing = {};
      (State.bankSms || []).forEach(function(it) { if (it && it.dedupeKey) existing[it.dedupeKey] = true; });
      var seen = {};
      var addedList = [];
      items.forEach(function(msg) {
        var body = (msg && typeof msg === "object") ? String(msg.body || "") : String(msg || "");
        var msgTs = (msg && typeof msg === "object" && Number(msg.ts) > 0) ? Number(msg.ts) : Date.now();
        var parsed = parseSingleBankSms(body, toDateKey(msgTs));
        if (!parsed) return;
        if (!parsed.time) {
          var dObj = new Date(msgTs);
          if (!isNaN(dObj.getTime())) {
            parsed.time = String(dObj.getHours()).padStart(2, "0") + ":" + String(dObj.getMinutes()).padStart(2, "0");
          }
        }
        if (existing[parsed.dedupeKey] || seen[parsed.dedupeKey]) return;
        seen[parsed.dedupeKey] = true;
        addedList.push({
          id: generateUid(),
          bank: parsed.bank,
          dir: parsed.dir,
          amount: parsed.amount,
          ref: parsed.ref,
          party: parsed.party,
          dateKey: parsed.dateKey,
          time: parsed.time,
          raw: parsed.raw,
          dedupeKey: parsed.dedupeKey,
          ts: msgTs
        });
      });
      if (addedList.length === 0) return 0;
      State.bankSms = sanitizeBankSms(addedList.concat(State.bankSms || []));
      saveStorage();
      render();
      fireSuccessBurst(addedList.length + " Bank SMS Auto-Read");
      notify(addedList.length + " Bank SMS Added");
      return addedList.length;
    }

    function drainPendingAndroidSms() {
      try {
        if (!window.AndroidBridge || typeof window.AndroidBridge.drainPendingSms !== "function") return 0;
        var rawJson = window.AndroidBridge.drainPendingSms();
        if (!rawJson) return 0;
        var items = JSON.parse(rawJson);
        var count = ingestNativeSmsItems(items);
        if (typeof window.AndroidBridge.clearPendingSms === "function") {
          window.AndroidBridge.clearPendingSms();
        }
        return count;
      } catch (e) {
        return 0;
      }
    }

    document.getElementById("btnSmsGrantPerm").onclick = function() {
      if (window.AndroidBridge && typeof window.AndroidBridge.requestSmsPermission === "function") {
        window.AndroidBridge.requestSmsPermission();
      }
    };

    document.getElementById("btnSmsScanInbox").onclick = function() {
      if (!window.AndroidBridge || typeof window.AndroidBridge.scanBankInbox !== "function") return;
      try {
        var rawJson = window.AndroidBridge.scanBankInbox(14);
        var items = rawJson ? JSON.parse(rawJson) : [];
        var count = ingestNativeSmsItems(items);
        if (count === 0) notify("No New Bank SMS");
      } catch (e) {
        notify("Inbox Scan Failed");
      }
    };

    window.drainPendingAndroidSms = drainPendingAndroidSms;
    window.__onNativeSmsReceived = function() {
      drainPendingAndroidSms();
      render();
    };
    window.__onNativeSmsPermissionChanged = function() {
      drainPendingAndroidSms();
      render();
    };

    // Hook for optional direct text import from Android bridge
    window.importBankSmsText = function(rawText) {
      var parsed = parseBankSmsBatch(rawText, toDateKey(Date.now())).filter(function(x) { return !x.duplicate; });
      if (parsed.length === 0) return 0;
      var mapped = parsed.map(function(x) {
        return {
          id: generateUid(), bank: x.bank, dir: x.dir, amount: x.amount,
          ref: x.ref, party: x.party, dateKey: x.dateKey, time: x.time,
          raw: x.raw, dedupeKey: x.dedupeKey, ts: Date.now()
        };
      });
      State.bankSms = sanitizeBankSms(mapped.concat(State.bankSms || []));
      saveStorage();
      render();
      notify(mapped.length + " Bank SMS Added");
      return mapped.length;
    };

  }

