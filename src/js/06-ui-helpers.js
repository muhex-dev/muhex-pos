  /* ==========================================================================
     6. DOM & UI RENDERING HELPERS
     ========================================================================== */
  function notify(msg) {
    var el = document.getElementById("toast");
    var lower = String(msg || "").toLowerCase();
    el.classList.remove("toast-ok", "toast-warn", "toast-err");
    if (/(invalid|empty|required|failed|full|error|enter )/.test(lower)) el.classList.add("toast-err");
    else if (/(deleted|reset|removed|cancelled|cleared|hidden)/.test(lower)) el.classList.add("toast-warn");
    else if (/(saved|copied|synced|settled|restored|merged|downloaded|updated|added|recovered|completed|visible|pulled)/.test(lower)) el.classList.add("toast-ok");
    el.textContent = msg;
    el.style.display = "none";
    void el.offsetWidth;
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function() { el.style.display = "none"; }, 1700);
  }

  // Smooth in-page confirmation dialog for destructive and important actions
  var _pendingConfirmFn = null;
  function closeConfirmModal() {
    var modal = document.getElementById("appConfirmModal");
    if (modal) modal.classList.remove("open");
    _pendingConfirmFn = null;
  }

  function showConfirmModal(title, message, okLabel, isDanger, onConfirm) {
    var modal = document.getElementById("appConfirmModal");
    var titleEl = document.getElementById("confirmTitle");
    var msgEl = document.getElementById("confirmMsg");
    var okBtn = document.getElementById("btnConfirmOk");
    if (!modal || !titleEl || !msgEl || !okBtn) {
      if (onConfirm) onConfirm();
      return;
    }
    titleEl.textContent = title || "Confirm Action";
    msgEl.textContent = message || "Are you sure you want to continue?";
    okBtn.textContent = okLabel || "Confirm";
    okBtn.classList.toggle("is-danger", !!isDanger);
    _pendingConfirmFn = onConfirm;
    modal.classList.add("open");
  }

  function requireConfirmation(btn, confirmText, actionFn) {
    var label = String(confirmText || "Confirm").replace(/\?$/, "").trim();
    var lower = label.toLowerCase();
    var isDanger = /(del|wipe|reset|clear|overwrite|cancel|✕)/.test(lower);
    var titleMap = {
      "del": "Delete Item?",
      "✕": "Remove Item?",
      "clear": "Clear Current List?",
      "cancel": "Cancel Editing?",
      "wipe all": "Reset All Logs?",
      "reset": "Reset Day Stock?",
      "overwrite": "Replace All Data?",
      "undo": "Restore Previous Snapshot?",
      "replace": "Replace Current Cart?",
      "all cash": "Save as Full Cash?",
      "cash": "Settle Debt with Cash?",
      "bank": "Settle Debt with Bank?",
      "calc": "Auto-Fill Today's Return?"
    };
    var msgMap = {
      "del": "This will permanently remove this record (you can undo from Backup).",
      "✕": "Remove this line item from the current cart?",
      "clear": "All items in this list will be cleared.",
      "cancel": "Unsaved edits to this order will be discarded.",
      "wipe all": "This clears all orders, expenses, stock logs, and notes. A safety snapshot will be saved.",
      "reset": "All stock inputs for the selected date will be cleared.",
      "overwrite": "Current data will be replaced with the pasted JSON backup.",
      "undo": "Your app data will revert to the last saved safety snapshot.",
      "replace": "Your active cart has items. Replace them with this order?",
      "all cash": "Save this entire order as Cash paid?",
      "cash": "Record this debt payment as Cash?",
      "bank": "Record this debt payment as Bank Transfer?",
      "calc": "Set T. Return to Beginning minus POS Sold for all visible products?"
    };
    var title = titleMap[lower] || (label + "?");
    var msg = msgMap[lower] || "Please confirm you want to proceed.";
    var okTxt = (label === "✕") ? "Remove" : (label || "Confirm");
    showConfirmModal(title, msg, okTxt, isDanger, actionFn);
  }

  function copyTextUniversal(text, cb) {
    var fallback = function() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        if (cb) cb(true);
      } catch (e) {
        if (cb) cb(false);
      }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function() { if (cb) cb(true); }).catch(fallback);
    } else {
      fallback();
    }
  }

  function syncThemeColorMeta() {
    var isCalc = document.body.classList.contains("on-calc-tab");
    var surf = (State.settings && State.settings.surfaceTheme) || (document.body.classList.contains("dark-mode") ? "dark" : "light");
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) return;
    if (surf === "amoled" || (surf === "dark" && isCalc)) metaTheme.setAttribute("content", "#000000");
    else if (surf === "dark") metaTheme.setAttribute("content", "#161f2e");
    else if (surf === "warm") metaTheme.setAttribute("content", "#fffdf8");
    else metaTheme.setAttribute("content", "#ffffff");
  }

  function applyAppTheme(isDark) {
    var surf = (State.settings && State.settings.surfaceTheme) || (isDark ? "dark" : "light");
    if (isDark && surf !== "dark" && surf !== "amoled") surf = "dark";
    if (!isDark && surf !== "light" && surf !== "warm") surf = "light";
    State.settings.surfaceTheme = surf;
    var accent = (State.settings && State.settings.accentTheme) || "blue";

    document.body.classList.toggle("dark-mode", surf === "dark" || surf === "amoled");
    document.body.setAttribute("data-surface", surf);
    document.body.setAttribute("data-accent", accent);

    var darkFlag = (surf === "dark" || surf === "amoled");

    var surfNames = { light: "Light Mode", warm: "Warm Paper", dark: "Dark Mode", amoled: "AMOLED Black" };
    var accNames = { blue: "Blue", emerald: "Emerald", violet: "Violet", amber: "Amber", rose: "Rose", slate: "Slate" };
    var modeLbl = document.getElementById("lblThemeModeStatus");
    if (modeLbl) modeLbl.textContent = (surfNames[surf] || "Light Mode") + " • " + (accNames[accent] || "Blue");

    document.querySelectorAll("#themeSurfaceGrid .theme-surface-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-surface") === surf);
    });
    document.querySelectorAll("#themeAccentGrid .theme-accent-btn").forEach(function(b) {
      b.classList.toggle("active", b.getAttribute("data-accent") === accent);
    });
    syncThemeColorMeta();
  }

  function playIconAnim(el, durationMs) {
    if (!el || isReducedMotion()) return;
    el.classList.remove("li-play");
    void el.offsetWidth;
    el.classList.add("li-play");
    clearTimeout(el._liTimer);
    el._liTimer = setTimeout(function() {
      el.classList.remove("li-play");
    }, durationMs || 650);
  }

  function toggleGlobalTheme() {
    var isDark = !document.body.classList.contains("dark-mode");
    applyAppTheme(isDark);
    safeStorageSet("ul_pos_theme_v11", isDark ? "dark" : "light");
    saveStorage();
  }

  var _backupReminderDismissed = false;

  function getBackupOverdueDays() {
    var totalRecs = State.history.length + State.expenses.length;
    if (totalRecs === 0) return -1;
    var rawTs = 0;
    try { rawTs = parseInt(localStorage.getItem("ul_pos_last_backup_v11") || "0", 10) || 0; } catch (e) {}
    if (!rawTs) return 999;
    var diffDays = Math.floor((Date.now() - rawTs) / 86400000);
    return diffDays;
  }

  function updateSafetyStatusUI() {
    var infoEl = document.getElementById("lblLastSavedInfo");
    var undoBtn = document.getElementById("btnUndoRecovery");
    var barEl = document.getElementById("safetyStatusBar");
    var healthEl = document.getElementById("backupHealthLbl");
    var bannerEl = document.getElementById("dashBackupReminder");
    var bannerTxt = document.getElementById("dashBackupReminderText");
    var kb = getStorageUsageKb();
    var overdueDays = getBackupOverdueDays();
    var isOverdue = overdueDays >= 7;

    if (infoEl) {
      var totalRecs = State.history.length + State.expenses.length;
      var vaultTag = IdVault.isReady() ? " • IDB Vault" : "";
      infoEl.textContent = State.products.length + " SKUs • " + totalRecs + " Logs • " + kb + " KB" + vaultTag;
    }
    if (barEl && healthEl) {
      if (kb > 3500) {
        healthEl.innerHTML = uiIcon("alert", "ui-ico-xs") + "<span>Storage High</span>";
        healthEl.style.color = "var(--warn)";
        barEl.style.background = "var(--warn-soft)";
        barEl.style.borderColor = "var(--warn-border)";
        barEl.style.color = "var(--warn)";
      } else if (isOverdue) {
        healthEl.innerHTML = uiIcon("alert", "ui-ico-xs") + "<span>" + (overdueDays >= 999 ? "Not Backed Up" : (overdueDays + "d Since Backup")) + "</span>";
        healthEl.style.color = "var(--warn)";
        barEl.style.background = "var(--warn-soft)";
        barEl.style.borderColor = "var(--warn-border)";
        barEl.style.color = "var(--warn)";
      } else {
        healthEl.innerHTML = uiIcon("check", "ui-ico-xs") + "<span>Protected</span>";
        healthEl.style.color = "var(--green)";
        barEl.style.background = "var(--green-soft)";
        barEl.style.borderColor = "var(--green-border)";
        barEl.style.color = "var(--green)";
      }
    }
    if (bannerEl && bannerTxt) {
      if (isOverdue && !_backupReminderDismissed) {
        bannerTxt.textContent = overdueDays >= 999
          ? "No JSON backup yet — export a copy to protect your sales."
          : ("Backup overdue (" + overdueDays + " days since last export).");
        bannerEl.classList.add("show");
      } else {
        bannerEl.classList.remove("show");
      }
    }
    if (undoBtn) {
      var stackCheck = safeStorageGet("ul_pos_safety_stack_v11", []);
      var hasSnap = Array.isArray(stackCheck) && stackCheck.length > 0;
      if (!hasSnap) {
        try { hasSnap = !!localStorage.getItem("ul_pos_safety_snap_v11"); } catch (e) {}
      }
      undoBtn.style.display = hasSnap ? "inline-flex" : "none";
    }
  }

  var TAB_ORDER = ["dashboard", "history", "stock", "pos", "products", "calc", "settings"];
  var _lastCartCount = -1;
  var _lastGrandStr = "";
  var _lastAnimatedCartKey = null;

  function triggerPulseClass(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function haptic(ms) {
    if (State.settings && State.settings.haptics === false) return;
    try {
      if (navigator && typeof navigator.vibrate === "function") navigator.vibrate(ms || 8);
    } catch (e) {}
  }

  function isReducedMotion() {
    if (State.settings && State.settings.reduceMotion) return true;
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function syncNavGlowBar() {
    var bar = document.getElementById("navGlowBar");
    var nav = document.getElementById("bottomNav");
    if (!bar || !nav) return;
    var activeBtn = nav.querySelector(".nav-btn.active");
    if (!activeBtn) {
      bar.style.opacity = "0";
      return;
    }
    var navRect = nav.getBoundingClientRect();
    var btnRect = activeBtn.getBoundingClientRect();
    if (!navRect.width || !btnRect.width) return;
    var barW = Math.min(36, Math.max(22, Math.round(btnRect.width * 0.55)));
    var targetX = Math.round((btnRect.left - navRect.left) + (btnRect.width - barW) / 2);
    bar.style.width = barW + "px";
    bar.style.opacity = "1";
    bar.style.transform = "translate3d(" + targetX + "px, 0, 0)";
  }


  function animateNumericRoll(el, targetVal) {
    if (!el) return;
    var target = round2(targetVal);
    var prev = (typeof el._lastRollVal === "number" && isFinite(el._lastRollVal)) ? el._lastRollVal : 0;
    if (el._rollRafId) {
      cancelAnimationFrame(el._rollRafId);
      el._rollRafId = null;
    }
    el._lastRollVal = target;
    if (isReducedMotion() || typeof requestAnimationFrame !== "function" || Math.abs(target - prev) < 0.01) {
      el.textContent = fmt(target);
      return;
    }
    triggerPulseClass(el, "kpi-roll-pop");
    var startTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    var duration = 460;
    var delta = target - prev;
    function tick(now) {
      var tNow = (typeof now === "number") ? now : Date.now();
      var p = Math.min(1, Math.max(0, (tNow - startTs) / duration));
      var eased = 1 - Math.pow(1 - p, 4);
      if (p < 1) {
        el.textContent = fmt(prev + delta * eased);
        el._rollRafId = requestAnimationFrame(tick);
      } else {
        el.textContent = fmt(target);
        el._rollRafId = null;
      }
    }
    el._rollRafId = requestAnimationFrame(tick);
  }

  function fireSuccessBurst(label) {
    haptic(14);
    if (isReducedMotion()) return;
    var existing = document.querySelector(".saved-confirm-pill");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var pill = document.createElement("div");
    pill.className = "saved-confirm-pill";
    pill.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" stroke-opacity="0.35"></circle><path d="M8.5 12.4l2.4 2.4 4.8-5.1"></path></svg><span>' + escHtml(label || "Saved") + '</span>';
    document.body.appendChild(pill);
    setTimeout(function() { if (pill.parentNode) pill.parentNode.removeChild(pill); }, 880);
  }

  function syncFabState() {
    var fab = document.getElementById("btnCenterAction");
    var badge = document.getElementById("navCartBadge");
    if (!fab) return;
    var activeViewId = (document.querySelector(".view.active") || {}).id || "view-dashboard";
    var isPos = activeViewId === "view-pos";
    fab.classList.toggle("pos-active", isPos);
    var count = State.cart.length;
    fab.classList.toggle("has-cart-glow", count > 0 && !isPos);
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle("has-items", count > 0);
      if (_lastCartCount !== -1 && count !== _lastCartCount && count > 0) {
        triggerPulseClass(badge, "badge-pop");
      }
      _lastCartCount = count;
    }
  }

  var _navBackStack = ["dashboard"];
  var _exitBackArmTs = 0;

  function switchView(tabName, fromBack) {
    if (_saveStorageTimer) saveStorage();
    if (document.activeElement && document.activeElement.tagName === "INPUT") {
      try { document.activeElement.blur(); } catch (e) {}
    }
    var prevEl = document.querySelector(".view.active");
    var prevTab = prevEl ? prevEl.id.replace("view-", "") : "dashboard";
    if (!fromBack && tabName && tabName !== prevTab) {
      if (_navBackStack[_navBackStack.length - 1] !== tabName) {
        _navBackStack.push(tabName);
        if (_navBackStack.length > 25) _navBackStack.shift();
      }
      _exitBackArmTs = 0;
    }
    var prevIdx = TAB_ORDER.indexOf(prevTab);
    var nextIdx = TAB_ORDER.indexOf(tabName);
    var dirCls = (tabName === "pos") ? "anim-from-fab" : (nextIdx > prevIdx ? "anim-from-right" : (nextIdx < prevIdx ? "anim-from-left" : ""));

    TAB_ORDER.forEach(function(v) {
      var el = document.getElementById("view-" + v);
      if (!el) return;
      el.classList.remove("anim-from-right", "anim-from-left", "anim-from-fab", "view-entering");
      clearTimeout(el._enterTimer);
      var isTarget = (v === tabName);
      el.classList.toggle("active", isTarget);
      if (isTarget && dirCls) {
        void el.offsetWidth;
        el.classList.add(dirCls);
        if (!isReducedMotion()) {
          el.classList.add("view-entering");
          el._enterTimer = setTimeout(function() {
            el.classList.remove("view-entering");
          }, 560);
        }
      }
    });
    document.body.classList.toggle("on-calc-tab", tabName === "calc");
    syncThemeColorMeta();

    var ctxMap = {
      dashboard: "Dashboard",
      history: "History",
      stock: "Stock",
      pos: "POS",
      products: "Catalog",
      calc: "Calculator",
      settings: "Menu & Settings"
    };
    var ctxEl = document.getElementById("headerCtxPill");
    if (ctxEl && ctxMap[tabName]) {
      ctxEl.textContent = ctxMap[tabName];
      triggerPulseClass(ctxEl, "pill-bump");
    }

    document.querySelectorAll("#bottomNav .nav-btn").forEach(function(b) {
      var isMatch = (b.getAttribute("data-tab") === tabName);
      b.classList.toggle("active", isMatch);
      if (isMatch) playIconAnim(b, 650);
    });
    if (tabName === "pos") {
      playIconAnim(document.getElementById("btnCenterAction"), 480);
    }
    setTimeout(syncNavGlowBar, 10);
    haptic(6);
    if (tabName === "dashboard" && prevTab !== "dashboard" && !isReducedMotion()) {
      ["sumRev", "sumCash", "sumBank", "sumCredit", "sumExpVal", "sumNetCash"].forEach(function(id) {
        var kEl = document.getElementById(id);
        if (kEl) kEl._lastRollVal = 0;
      });
    }
    if (tabName === "calc") {
      closeOledDrawers();
      updateCalcUI();
    }
    syncFabState();
    render();
  }

  function togglePayDrawer(forceState) {
    State.payExpanded = typeof forceState === "boolean" ? forceState : !State.payExpanded;
    var sec = document.getElementById("paySection");
    var bkd = document.getElementById("payBackdrop");
    var btn = document.getElementById("lblPayToggleBtn");
    sec.classList.toggle("expanded", State.payExpanded);
    if (bkd) bkd.classList.toggle("open", State.payExpanded);
    btn.innerHTML = State.payExpanded ? ('<span>Close</span>' + uiIcon("chevDown", "ui-ico-xs")) : ('<span>Split / Debt</span>' + uiIcon("chevUp", "ui-ico-xs"));
    if (!State.payExpanded) {
      var sb = document.getElementById("shopSuggestBar");
      if (sb) sb.classList.remove("open");
    }
    if (typeof window._muhexOnPayDrawerToggle === "function") {
      window._muhexOnPayDrawerToggle(State.payExpanded);
    }
  }

  function clearOrderState() {
    State.cart = [];
    State.currentPayments = [];
    State.activeCartKey = null;
    document.getElementById("editOrderId").value = "";
    document.getElementById("inpShop").value = "";
    document.getElementById("inpBankRef").value = "";
    document.getElementById("payAmountInput").value = "";
    togglePayDrawer(false);
    if (typeof window._muhexCloseKeypad === "function") {
      window._muhexCloseKeypad();
    }
    saveDraftStorage();
  }

  function syncDateSelectors() {
    var todayKey = toDateKey(Date.now());
    var uniqueDates = {};
    uniqueDates[todayKey] = true;
    State.history.forEach(function(h) {
      uniqueDates[toDateKey(h.id)] = true;
      if (Array.isArray(h.payments)) {
        h.payments.forEach(function(pm) {
          if (pm && pm.settledDateKey && /^\d{4}-\d{2}-\d{2}$/.test(pm.settledDateKey)) {
            uniqueDates[pm.settledDateKey] = true;
          }
        });
      }
    });
    State.expenses.forEach(function(e) { uniqueDates[toDateKey(e.id)] = true; });
    Object.keys(State.dailyStock || {}).forEach(function(k) { if (k && k !== "all") uniqueDates[k] = true; });
    Object.keys(State.dailyNotes || {}).forEach(function(k) { if (k && k !== "all") uniqueDates[k] = true; });
    delete uniqueDates["unknown"];
    var dateKeys = Object.keys(uniqueDates).sort().reverse();
    var dateSig = dateKeys.join(",");

    var targetVal = (State.selectedDateKey === "today") ? todayKey : State.selectedDateKey;
    if (targetVal !== "all" && !uniqueDates[targetVal]) targetVal = todayKey;

    ["dailyReportSelector", "histDateSelector", "stockDateSelector"].forEach(function(selId) {
      var sel = document.getElementById(selId);
      if (!sel) return;
      if (sel.getAttribute("data-sig") !== dateSig) {
        sel.innerHTML = "";
        dateKeys.forEach(function(dk) {
          var opt = document.createElement("option");
          opt.value = dk;
          var niceDate = formatDateKeyLabel(dk);
          opt.textContent = (dk === todayKey) ? "Today • " + niceDate : niceDate;
          sel.appendChild(opt);
        });
        var allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = "All Dates";
        sel.appendChild(allOpt);
        sel.setAttribute("data-sig", dateSig);
      }
      sel.value = targetVal;
    });

    return targetVal;
  }

  function updateShopAndCategorySuggestions() {
    var shopDatalist = document.getElementById("shopListSuggestions");
    if (shopDatalist) {
      var uniqueShops = {};
      State.history.forEach(function(h) {
        if (h.shop && h.shop !== "Walk-in") uniqueShops[h.shop] = true;
      });
      var shopList = Object.keys(uniqueShops);
      var shopSig = shopList.join("|");
      if (shopDatalist.getAttribute("data-sig") !== shopSig) {
        shopDatalist.innerHTML = shopList.map(function(s) {
          return '<option value="' + escHtml(s) + '">';
        }).join("");
        shopDatalist.setAttribute("data-sig", shopSig);
      }
    }
    var shopInpEl = document.getElementById("inpShop");
    if (shopInpEl && document.activeElement === shopInpEl) {
      renderShopSuggestChips(true);
    }

    var catMap = {};
    State.products.forEach(function(p) {
      if (p.hidden) return;
      var c = getProductCategory(p);
      if (!c) return;
      var key = c.toLowerCase();
      if (key !== "all" && !catMap[key]) catMap[key] = c;
    });
    var catKeys = Object.keys(catMap).map(function(k) { return catMap[k]; });
    var catSig = catKeys.join("|");

    var catDatalist = document.getElementById("catListSuggestions");
    if (catDatalist && catDatalist.getAttribute("data-sig") !== catSig) {
      catDatalist.innerHTML = catKeys.map(function(c) {
        return '<option value="' + escHtml(c) + '">';
      }).join("");
      catDatalist.setAttribute("data-sig", catSig);
    }

    var chipsContainer = document.getElementById("categoryChips");
    if (chipsContainer) {
      var activeLower = (State.activeCategory || "all").toLowerCase();
      if (activeLower !== "all" && !catMap[activeLower]) {
        State.activeCategory = "all";
        activeLower = "all";
      }
      if (chipsContainer.getAttribute("data-sig") !== catSig) {
        var html = '<span class="cat-chip' + (activeLower === "all" ? " active" : "") + '" data-cat="all">All</span>';
        catKeys.forEach(function(c) {
          var isAct = (activeLower === c.toLowerCase());
          html += '<span class="cat-chip' + (isAct ? " active" : "") + '" data-cat="' + escHtml(c) + '">' + escHtml(c) + "</span>";
        });
        chipsContainer.innerHTML = html;
        chipsContainer.setAttribute("data-sig", catSig);
      } else {
        chipsContainer.querySelectorAll(".cat-chip").forEach(function(el) {
          var elCat = (el.getAttribute("data-cat") || "").toLowerCase();
          el.classList.toggle("active", elCat === activeLower);
        });
      }
    }
  }

  function getRecentShopNames(queryStr) {
    var q = String(queryStr || "").toLowerCase().trim();
    var seen = {};
    var list = [];
    State.history.forEach(function(h) {
      var s = String(h && h.shop || "").trim();
      if (!s || s.toLowerCase() === "walk-in") return;
      var k = s.toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      if (!q || k.indexOf(q) !== -1) list.push(s);
    });
    return list;
  }

  function renderShopSuggestChips(forceShow) {
    var bar = document.getElementById("shopSuggestBar");
    var inp = document.getElementById("inpShop");
    if (!bar || !inp) return;
    if (!forceShow) {
      bar.classList.remove("open");
      return;
    }
    var shops = getRecentShopNames(inp.value);
    if (shops.length === 0) {
      bar.innerHTML = "";
      bar.classList.remove("open");
      return;
    }
    bar.innerHTML = "";
    shops.forEach(function(shopName) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "shop-suggest-chip";
      chip.textContent = shopName;
      chip.onpointerdown = function(ev) {
        ev.preventDefault();
        inp.value = shopName;
        saveDraftStorage();
        bar.classList.remove("open");
      };
      bar.appendChild(chip);
    });
    bar.classList.add("open");
  }

  function getProductCartKey(prod) {
    return String(prod.id) + "_csps";
  }

  function findProductCartItem(prod) {
    var key = getProductCartKey(prod);
    return State.cart.find(function(c) {
      return c.key === key || String(c.key || "").indexOf(String(prod.id) + "_") === 0;
    });
  }

  function getActiveTarget() {
    if (State.activeCartKey && State.activeCartKey.indexOf("cus_") === 0) {
      var cusItem = State.cart.find(function(c) { return c.key === State.activeCartKey; });
      if (cusItem) {
        return { mode: "custom", cartItem: cusItem, name: cusItem.name, unitLabel: "Cus", qty: cusItem.qty, displayQty: String(cusItem.qty), rate: cusItem.price };
      }
      State.activeCartKey = null;
    }
    var visibleList = State.products.filter(function(p) { return !p.hidden; });
    var prod = visibleList.find(function(p) { return p.id === State.activeProdId; }) || visibleList[0];
    if (!prod) return null;
    State.activeProdId = prod.id;
    var u = getUnitRate(prod);
    var key = getProductCartKey(prod);
    State.activeCartKey = key;
    var cItem = findProductCartItem(prod);
    var pk = Math.max(1, prod.pack || 1);
    var pcs = cItem ? getCartItemPieces(cItem, prod) : 0;
    var cspsStr = cItem ? piecesToCtnPcInput(pcs, pk) : "0";
    return {
      mode: "product",
      prod: prod,
      cartItem: cItem,
      key: key,
      name: prod.name,
      unitLabel: u.label,
      pieces: pcs,
      qty: parseFloat(cspsStr) || 0,
      displayQty: cspsStr,
      rate: u.rate
    };
  }

  function updateUniversalBar() {
    var target = getActiveTarget();
    var bar = document.getElementById("uniStepperBar");
    var nameEl = document.getElementById("uniTargetName");
    var totEl = document.getElementById("uniTargetTotal");
    var segEl = document.getElementById("uniUnitSeg");
    var unitBtn = document.getElementById("btnUniUnitCycle");
    var qtyLbl = document.getElementById("uniQtyLbl");
    var qtyInp = document.getElementById("inpUniQty");
    var zeroBtn = document.getElementById("btnUniZero");

    if (!target) {
      bar.classList.remove("has-target");
      nameEl.textContent = "Select Item";
      if (totEl) totEl.textContent = "";
      if (segEl) segEl.style.display = "none";
      unitBtn.style.display = "none";
      if (qtyLbl) qtyLbl.textContent = "cs.ps";
      qtyInp.value = "0";
      if (zeroBtn) zeroBtn.classList.remove("visible");
      return;
    }

    var hasQty = target.qty > 0 || (target.pieces && target.pieces > 0);
    bar.classList.toggle("has-target", !!hasQty);
    nameEl.textContent = target.name;
    qtyInp.value = target.displayQty !== undefined ? target.displayQty : String(target.qty);
    if (zeroBtn) zeroBtn.classList.toggle("visible", !!hasQty);

    var lineTot = target.cartItem ? round2(target.cartItem.total) : 0;
    if (totEl) totEl.textContent = lineTot > 0 ? fmt(lineTot) : "";

    if (target.mode === "product") {
      var uMode = target.prod.unit || "ctn";
      if (segEl) {
        segEl.style.display = "inline-grid";
        segEl.querySelectorAll(".uni-seg-btn").forEach(function(b) {
          b.classList.toggle("active", b.getAttribute("data-unit") === uMode);
        });
      }
      unitBtn.style.display = "none";
      if (qtyLbl) qtyLbl.textContent = "cs.ps";
    } else {
      if (segEl) segEl.style.display = "none";
      unitBtn.style.display = "inline-flex";
      unitBtn.classList.add("is-static");
      unitBtn.textContent = fmt(target.rate);
      if (qtyLbl) qtyLbl.textContent = "qty";
    }
  }

  function updatePaymentDisplay() {
    var t = calcOrderTotals();
    var pTot = getPaymentTotals();
    var paid = round2(pTot.cash + pTot.transfer);
    var diff = round2(t.grand - paid);

    var payAmtInp = document.getElementById("payAmountInput");
    if (payAmtInp) {
      payAmtInp.placeholder = diff > 0.009 ? ("Rem: " + fmt(diff)) : "0.00";
    }


    var subEl = document.getElementById("lblCollapsedPaySub");
    if (t.grand === 0) subEl.textContent = "Ready";
    else if (paid === 0) subEl.textContent = "Unpaid";
    else if (diff > 0.009) subEl.textContent = "Debt: " + fmt(diff);
    else if (diff < -0.009) subEl.textContent = "Change: " + fmt(Math.abs(diff));
    else subEl.textContent = "Paid";

    var pList = document.getElementById("paymentEntriesList");
    pList.innerHTML = "";
    State.currentPayments.forEach(function(p) {
      var chip = document.createElement("div");
      chip.style.cssText = "padding:4px 8px; border-radius:var(--r-sm); border:1px solid " + (p.type === "Cash" ? "var(--green-border)" : "var(--primary-border)") + "; display:flex; justify-content:space-between; align-items:center; background:" + (p.type === "Cash" ? "var(--green-soft)" : "var(--primary-soft)");
      chip.innerHTML = "<div style='font-weight:800; font-size:10.5px; color:" + (p.type === "Cash" ? "var(--green)" : "var(--primary)") + "'>" + (p.type === "Cash" ? "Cash" : "Bank") + ": <strong style='font-size:11.5px; color:var(--text);'>" + fmt(p.amount) + "</strong></div>";
      var dBtn = document.createElement("button");
      dBtn.innerHTML = uiIcon("x", "ui-ico-xs");
      dBtn.className = "btn-mini b-del";
      dBtn.style.cssText = "height:19px; padding:0 5px;";
      dBtn.onclick = function() {
        State.currentPayments = State.currentPayments.filter(function(x) { return x.id !== p.id; });
        saveDraftStorage();
        render();
      };
      chip.appendChild(dBtn);
      pList.appendChild(chip);
    });

    var progCash = document.getElementById("payProgCash");
    var progBank = document.getElementById("payProgBank");
    if (progCash && progBank) {
      if (t.grand > 0) {
        var cPctBar = Math.min(100, Math.round((pTot.cash / t.grand) * 100));
        var bPctBar = Math.min(Math.max(0, 100 - cPctBar), Math.round((pTot.transfer / t.grand) * 100));
        progCash.style.width = cPctBar + "%";
        progBank.style.width = bPctBar + "%";
      } else {
        progCash.style.width = "0%";
        progBank.style.width = "0%";
      }
    }

    document.getElementById("bankNameRow").style.display = pTot.transfer > 0 ? "block" : "none";

    var banner = document.getElementById("creditBanner");
    var statusLbl = document.getElementById("lblCreditStatus");
    var outCred = document.getElementById("outCredit");
    if (diff > 0.009) {
      banner.style.background = "var(--warn-soft)";
      banner.style.borderColor = "var(--warn-border)";
      banner.style.color = "var(--warn)";
      statusLbl.textContent = "Debt";
      outCred.textContent = fmt(diff);
    } else if (diff < -0.009) {
      banner.style.background = "var(--primary-soft)";
      banner.style.borderColor = "var(--primary-border)";
      banner.style.color = "var(--primary)";
      statusLbl.textContent = "Change";
      outCred.textContent = fmt(Math.abs(diff));
    } else {
      banner.style.background = "var(--green-soft)";
      banner.style.borderColor = "var(--green-border)";
      banner.style.color = "var(--green)";
      statusLbl.textContent = "Settled";
      outCred.textContent = "0.00";
    }
  }

