  /* ==========================================================================
     6B. DUAL-CALENDAR (ETHIOPIAN + GREGORIAN) DATE PICKER BOTTOM SHEET
     ========================================================================== */
  var _dpViewState = {
    mode: "gc",
    gcYear: 2026,
    gcMonth: 12,
    etYear: 2019,
    etMonth: 4
  };

  function isValidDateKey(dk) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(dk || ""));
  }

  function buildDateActivityMap() {
    var map = {};
    function ensure(dk) {
      if (!isValidDateKey(dk)) return null;
      if (!map[dk]) map[dk] = { orders: 0, settlements: 0, expenses: 0, stock: 0, notes: 0 };
      return map[dk];
    }
    State.history.forEach(function(h) {
      var bucket = ensure(toDateKey(h.id));
      if (bucket) bucket.orders++;
      if (Array.isArray(h.payments)) {
        h.payments.forEach(function(pm) {
          if (pm && pm.settledDateKey && pm.settledDateKey !== toDateKey(h.id)) {
            var sBucket = ensure(pm.settledDateKey);
            if (sBucket) sBucket.settlements++;
          }
        });
      }
    });
    State.expenses.forEach(function(e) {
      var bucket = ensure(toDateKey(e.id));
      if (bucket) bucket.expenses++;
    });
    Object.keys(State.dailyStock || {}).forEach(function(dk) {
      if (hasStockActivityOnDate(State.dailyStock[dk])) {
        var bucket = ensure(dk);
        if (bucket) bucket.stock++;
      }
    });
    Object.keys(State.dailyNotes || {}).forEach(function(dk) {
      var arr = State.dailyNotes[dk];
      if (Array.isArray(arr) && arr.length > 0) {
        var bucket = ensure(dk);
        if (bucket) bucket.notes += arr.length;
      }
    });
    return map;
  }

  function getLastActiveDateKey(todayKey, actMap) {
    var keys = Object.keys(actMap || {}).sort().reverse();
    return keys[0] || todayKey;
  }

  function setDatePickerMonthFromKey(dk) {
    var safeDk = isValidDateKey(dk) ? dk : toDateKey(Date.now());
    var gc = parseDateKeyParts(safeDk);
    var et = dateKeyToEthiopian(safeDk);
    if (gc) {
      _dpViewState.gcYear = gc.year;
      _dpViewState.gcMonth = gc.month;
    }
    if (et) {
      _dpViewState.etYear = et.year;
      _dpViewState.etMonth = et.month;
    }
  }

  function selectDateKey(nextKey) {
    var todayKey = toDateKey(Date.now());
    if (nextKey === "all") {
      State.selectedDateKey = "all";
    } else if (nextKey === todayKey || nextKey === "today") {
      State.selectedDateKey = "today";
    } else if (isValidDateKey(nextKey)) {
      State.selectedDateKey = nextKey;
    } else {
      State.selectedDateKey = "today";
    }
    State.histPageLimit = 40;
    haptic(6);
    render();
  }

  function stepSelectedDate(delta) {
    var todayKey = toDateKey(Date.now());
    var cur = syncDateSelectors();
    if (cur === "all") {
      selectDateKey(delta < 0 ? addDaysToDateKey(todayKey, -1) : todayKey);
      return;
    }
    selectDateKey(addDaysToDateKey(cur, delta));
  }

  function isDatePickerOpen() {
    var ov = document.getElementById("datePickerModal");
    return !!(ov && ov.classList.contains("open"));
  }

  function openDatePicker() {
    var ov = document.getElementById("datePickerModal");
    if (!ov) return;
    _dpViewState.mode = getCalendarMode();
    var active = syncDateSelectors();
    setDatePickerMonthFromKey(active === "all" ? toDateKey(Date.now()) : active);
    renderDatePickerSheet();
    ov.classList.add("open");
    haptic(6);
  }

  function closeDatePicker() {
    var ov = document.getElementById("datePickerModal");
    if (ov) ov.classList.remove("open");
  }

  function shiftDatePickerMonth(delta) {
    if (_dpViewState.mode === "ec") {
      var m = _dpViewState.etMonth + delta;
      var y = _dpViewState.etYear;
      while (m > 13) { m -= 13; y++; }
      while (m < 1) { m += 13; y--; }
      _dpViewState.etYear = y;
      _dpViewState.etMonth = m;
    } else {
      var gm = _dpViewState.gcMonth + delta;
      var gy = _dpViewState.gcYear;
      while (gm > 12) { gm -= 12; gy++; }
      while (gm < 1) { gm += 12; gy--; }
      _dpViewState.gcYear = gy;
      _dpViewState.gcMonth = gm;
    }
    haptic(5);
    renderDatePickerSheet();
  }

  function renderDatePickerSheet() {
    var mode = _dpViewState.mode === "ec" ? "ec" : "gc";
    var todayKey = toDateKey(Date.now());
    var yesterdayKey = addDaysToDateKey(todayKey, -1);
    var activeKey = syncDateSelectors();
    var actMap = buildDateActivityMap();
    var lastActiveKey = getLastActiveDateKey(todayKey, actMap);

    // Calendar mode toggle
    document.querySelectorAll("#dpModeSeg [data-dp-mode]").forEach(function(btn) {
      btn.classList.toggle("active", btn.getAttribute("data-dp-mode") === mode);
    });

    // Quick pills active states
    var pillToday = document.getElementById("dpQuickToday");
    var pillYest = document.getElementById("dpQuickYesterday");
    var pillLast = document.getElementById("dpQuickLastActive");
    var pillAll = document.getElementById("dpQuickAll");
    if (pillToday) pillToday.classList.toggle("active", activeKey === todayKey);
    if (pillYest) pillYest.classList.toggle("active", activeKey === yesterdayKey);
    if (pillLast) {
      pillLast.classList.toggle("active", activeKey === lastActiveKey && lastActiveKey !== todayKey && lastActiveKey !== yesterdayKey);
      pillLast.disabled = !Object.keys(actMap).length;
    }
    if (pillAll) pillAll.classList.toggle("active", activeKey === "all");

    // Month heading + secondary range subtitle + day cells
    var cells = [];
    var firstKey = "";
    var lastKey = "";
    var startDow = 0;
    var primaryTitle = "";
    var subTitle = "";

    if (mode === "ec") {
      var ey = _dpViewState.etYear;
      var em = _dpViewState.etMonth;
      var eDays = getEthiopianMonthDays(ey, em);
      firstKey = ethiopianToDateKey(ey, em, 1);
      lastKey = ethiopianToDateKey(ey, em, eDays);
      startDow = getDateKeyWeekday(firstKey);
      primaryTitle = (ET_MONTHS[em - 1] || "") + " " + ey + " EC";
      var gStart = parseDateKeyParts(firstKey);
      var gEnd = parseDateKeyParts(lastKey);
      if (gStart && gEnd) {
        subTitle = (gStart.month === gEnd.month && gStart.year === gEnd.year)
          ? (MONTHS_SHORT[gStart.month - 1] + " " + gStart.day + "–" + gEnd.day + ", " + gStart.year)
          : (MONTHS_SHORT[gStart.month - 1] + " " + gStart.day + " – " + MONTHS_SHORT[gEnd.month - 1] + " " + gEnd.day + ", " + gEnd.year);
      }
      for (var ed = 1; ed <= eDays; ed++) {
        var dk = ethiopianToDateKey(ey, em, ed);
        var gp = parseDateKeyParts(dk);
        cells.push({ dk: dk, main: ed, sec: gp ? gp.day : "" });
      }
    } else {
      var gy = _dpViewState.gcYear;
      var gm = _dpViewState.gcMonth;
      var gDays = getGregorianMonthDays(gy, gm);
      firstKey = partsToDateKey(gy, gm, 1);
      lastKey = partsToDateKey(gy, gm, gDays);
      startDow = getDateKeyWeekday(firstKey);
      primaryTitle = (GC_MONTHS_LONG[gm - 1] || "") + " " + gy;
      var eStart = dateKeyToEthiopian(firstKey);
      var eEnd = dateKeyToEthiopian(lastKey);
      if (eStart && eEnd) {
        subTitle = (eStart.month === eEnd.month && eStart.year === eEnd.year)
          ? (eStart.monthName + " " + eStart.day + "–" + eEnd.day + ", " + eStart.year + " EC")
          : (eStart.monthShort + " " + eStart.day + " – " + eEnd.monthShort + " " + eEnd.day + ", " + eEnd.year + " EC");
      }
      for (var gd = 1; gd <= gDays; gd++) {
        var gdk = partsToDateKey(gy, gm, gd);
        var ep = dateKeyToEthiopian(gdk);
        cells.push({ dk: gdk, main: gd, sec: ep ? ep.day : "" });
      }
    }

    var titleEl = document.getElementById("dpMonthTitle");
    var subEl = document.getElementById("dpMonthSub");
    if (titleEl) titleEl.textContent = primaryTitle;
    if (subEl) subEl.textContent = subTitle;

    var gridEl = document.getElementById("dpDaysGrid");
    if (gridEl) {
      var htmlParts = [];
      for (var pad = 0; pad < startDow; pad++) {
        htmlParts.push('<span class="dp-cell dp-pad" aria-hidden="true"></span>');
      }
      cells.forEach(function(cell) {
        var isToday = cell.dk === todayKey;
        var isSel = cell.dk === activeKey;
        var isFuture = cell.dk > todayKey;
        var act = actMap[cell.dk];
        var cls = "dp-cell"
          + (isToday ? " is-today" : "")
          + (isSel ? " is-selected" : "")
          + (isFuture ? " is-future" : "");
        var dots = "";
        if (act) {
          if (act.orders > 0 || act.settlements > 0) dots += '<span class="dp-dot dot-sale"></span>';
          if (act.expenses > 0) dots += '<span class="dp-dot dot-exp"></span>';
          if (act.stock > 0 || act.notes > 0) dots += '<span class="dp-dot dot-stock"></span>';
        }
        var etFull = formatEthiopianLabel(cell.dk, true);
        var gcFull = formatDateKeyLabel(cell.dk);
        htmlParts.push(
          '<button type="button" class="' + cls + '" data-dk="' + cell.dk + '" aria-label="' + escHtml(gcFull + " / " + etFull) + '">'
          + '<span class="dp-sec">' + cell.sec + '</span>'
          + '<span class="dp-num">' + cell.main + '</span>'
          + '<span class="dp-dots">' + dots + '</span>'
          + '</button>'
        );
      });
      gridEl.innerHTML = htmlParts.join("");
    }

    // Selected-date footer summary
    var footDual = document.getElementById("dpFootDual");
    var footAct = document.getElementById("dpFootMeta");
    var jumpBtn = document.getElementById("dpJumpToday");
    if (footDual && footAct) {
      if (activeKey === "all") {
        footDual.textContent = "All Dates Combined";
        footAct.textContent = State.history.length + " orders • " + State.expenses.length + " expenses";
      } else {
        var wd = WEEKDAYS_SHORT[getDateKeyWeekday(activeKey)] || "";
        var gLbl = wd + ", " + formatDateKeyLabel(activeKey);
        var eLbl = formatEthiopianLabel(activeKey, true);
        footDual.textContent = mode === "ec" ? (eLbl + " • " + gLbl) : (gLbl + " • " + eLbl);
        var a = actMap[activeKey];
        if (!a) {
          footAct.textContent = "No activity recorded on this day";
        } else {
          var meta = [];
          if (a.orders > 0) meta.push(a.orders + (a.orders === 1 ? " order" : " orders"));
          if (a.settlements > 0) meta.push(a.settlements + (a.settlements === 1 ? " settlement" : " settlements"));
          if (a.expenses > 0) meta.push(a.expenses + (a.expenses === 1 ? " expense" : " expenses"));
          if (a.stock > 0) meta.push("Stock");
          if (a.notes > 0) meta.push(a.notes + (a.notes === 1 ? " note" : " notes"));
          footAct.textContent = meta.join(" • ");
        }
      }
    }
    if (jumpBtn) {
      var viewingTodayMonth = (mode === "ec")
        ? (_dpViewState.etYear === (dateKeyToEthiopian(todayKey) || {}).year && _dpViewState.etMonth === (dateKeyToEthiopian(todayKey) || {}).month)
        : (_dpViewState.gcYear === (parseDateKeyParts(todayKey) || {}).year && _dpViewState.gcMonth === (parseDateKeyParts(todayKey) || {}).month);
      jumpBtn.style.display = (viewingTodayMonth && activeKey === todayKey) ? "none" : "inline-flex";
    }
  }

  function bindDatePickerEvents() {
    ["dailyReportSelector", "histDateSelector", "stockDateSelector"].forEach(function(id) {
      var btn = document.getElementById(id);
      if (btn) btn.onclick = openDatePicker;
    });
    document.querySelectorAll("[data-date-step]").forEach(function(btn) {
      btn.onclick = function(e) {
        e.stopPropagation();
        var delta = parseInt(this.getAttribute("data-date-step"), 10) || 0;
        if (delta) stepSelectedDate(delta);
      };
    });

    var modal = document.getElementById("datePickerModal");
    if (!modal) return;
    modal.onclick = function(e) {
      if (e.target === modal) closeDatePicker();
    };
    var btnClose = document.getElementById("btnCloseDatePicker");
    if (btnClose) btnClose.onclick = closeDatePicker;

    var modeSeg = document.getElementById("dpModeSeg");
    if (modeSeg) {
      modeSeg.onclick = function(e) {
        var b = e.target.closest("[data-dp-mode]");
        if (!b) return;
        var nextMode = b.getAttribute("data-dp-mode") === "ec" ? "ec" : "gc";
        _dpViewState.mode = nextMode;
        State.settings.calendarMode = nextMode;
        var active = syncDateSelectors();
        setDatePickerMonthFromKey(active === "all" ? toDateKey(Date.now()) : active);
        saveStorage();
        render();
        renderDatePickerSheet();
        haptic(6);
      };
    }

    var prevBtn = document.getElementById("dpPrevMonth");
    var nextBtn = document.getElementById("dpNextMonth");
    if (prevBtn) prevBtn.onclick = function() { shiftDatePickerMonth(-1); };
    if (nextBtn) nextBtn.onclick = function() { shiftDatePickerMonth(1); };

    var pToday = document.getElementById("dpQuickToday");
    var pYest = document.getElementById("dpQuickYesterday");
    var pLast = document.getElementById("dpQuickLastActive");
    var pAll = document.getElementById("dpQuickAll");
    var jumpBtn = document.getElementById("dpJumpToday");

    if (pToday) pToday.onclick = function() { selectDateKey("today"); closeDatePicker(); };
    if (pYest) pYest.onclick = function() { selectDateKey(addDaysToDateKey(toDateKey(Date.now()), -1)); closeDatePicker(); };
    if (pLast) pLast.onclick = function() {
      var todayKey = toDateKey(Date.now());
      selectDateKey(getLastActiveDateKey(todayKey, buildDateActivityMap()));
      closeDatePicker();
    };
    if (pAll) pAll.onclick = function() { selectDateKey("all"); closeDatePicker(); };
    if (jumpBtn) jumpBtn.onclick = function() {
      var todayKey = toDateKey(Date.now());
      setDatePickerMonthFromKey(todayKey);
      selectDateKey("today");
      renderDatePickerSheet();
    };

    var gridEl = document.getElementById("dpDaysGrid");
    if (gridEl) {
      gridEl.onclick = function(e) {
        var cell = e.target.closest(".dp-cell[data-dk]");
        if (!cell) return;
        var dk = cell.getAttribute("data-dk");
        if (!isValidDateKey(dk)) return;
        selectDateKey(dk);
        closeDatePicker();
      };
    }
  }

