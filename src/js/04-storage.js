  /* ==========================================================================
     4. SAFE STORAGE & PERSISTENCE LAYER
     ========================================================================== */
  var _isHydrated = false;
  var _isSavingOrder = false;

  var IdVault = (function() {
    var DB_NAME = "MuhexPOS_Vault_DB";
    var STORE_NAME = "kv";
    var _ready = false;
    function openDb(cb) {
      try {
        if (!window.indexedDB) return cb(null);
        var req = window.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function(ev) {
          var db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        req.onsuccess = function(ev) {
          _ready = true;
          cb(ev.target.result);
        };
        req.onerror = function() { cb(null); };
      } catch (e) { cb(null); }
    }
    return {
      isReady: function() { return _ready; },
      write: function(payloadObj, onDone) {
        openDb(function(db) {
          if (!db) { if (onDone) onDone(false); return; }
          try {
            var tx = db.transaction(STORE_NAME, "readwrite");
            tx.objectStore(STORE_NAME).put(payloadObj, "master");
            tx.oncomplete = function() {
              _ready = true;
              try { db.close(); } catch (e) {}
              if (onDone) onDone(true);
            };
            tx.onerror = function() {
              try { db.close(); } catch (e) {}
              if (onDone) onDone(false);
            };
          } catch (e) {
            try { db.close(); } catch (err) {}
            if (onDone) onDone(false);
          }
        });
      },
      read: function(cb) {
        openDb(function(db) {
          if (!db) return cb(null);
          try {
            var tx = db.transaction(STORE_NAME, "readonly");
            var req = tx.objectStore(STORE_NAME).get("master");
            req.onsuccess = function() {
              var val = req.result || null;
              try { db.close(); } catch (e) {}
              cb(val);
            };
            req.onerror = function() {
              try { db.close(); } catch (e) {}
              cb(null);
            };
          } catch (e) {
            try { db.close(); } catch (err) {}
            cb(null);
          }
        });
      }
    };
  })();

  // Offline salted hash so 4-digit PIN is never stored or leaked in plaintext
  function hashPin(pin) {
    var s = "muhex_pin_v2::" + String(pin || "");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "h_" + (h >>> 0).toString(16);
  }

  function hasActivePin() {
    var p = State.settings && State.settings.pinCode;
    return !!(p && (/^h_[0-9a-f]+$/.test(p) || /^\d{4}$/.test(p)));
  }

  function verifyPinMatch(entered) {
    var stored = State.settings && State.settings.pinCode;
    if (!stored) return true;
    if (/^h_[0-9a-f]+$/.test(stored)) return hashPin(entered) === stored;
    return String(entered) === String(stored);
  }

  function getExportableSettings() {
    var copy = {};
    Object.keys(State.settings || {}).forEach(function(k) {
      if (k !== "pinCode") copy[k] = State.settings[k];
    });
    return copy;
  }

  function applySettingsObject(stObj) {
    if (!stObj || typeof stObj !== "object") return;
    if (stObj.storeName && String(stObj.storeName).trim()) State.settings.storeName = String(stObj.storeName).trim();
    if (stObj.currency && String(stObj.currency).trim()) State.settings.currency = String(stObj.currency).trim().toUpperCase().slice(0, 6);
    if (typeof stObj.repName === "string") State.settings.repName = stObj.repName.trim();
    if (typeof stObj.receiptFooter === "string") State.settings.receiptFooter = stObj.receiptFooter.trim();
    if (stObj.defaultUnit === "ctn" || stObj.defaultUnit === "pc" || stObj.defaultUnit === "doz") State.settings.defaultUnit = stObj.defaultUnit;
    if (stObj.defaultPosLayout === "grid" || stObj.defaultPosLayout === "list") {
      State.settings.defaultPosLayout = stObj.defaultPosLayout;
      State.posLayout = stObj.defaultPosLayout;
    }
    if (stObj.dailyTarget !== undefined && !isNaN(parseFloat(stObj.dailyTarget))) State.settings.dailyTarget = Math.max(0, round2(parseFloat(stObj.dailyTarget)));
    if (typeof stObj.requireShopForDebt === "boolean") State.settings.requireShopForDebt = stObj.requireShopForDebt;
    if (typeof stObj.autoPullYRet === "boolean") State.settings.autoPullYRet = stObj.autoPullYRet;
    if (typeof stObj.bankChips === "string" && stObj.bankChips.trim()) State.settings.bankChips = stObj.bankChips.trim();
    if (typeof stObj.haptics === "boolean") State.settings.haptics = stObj.haptics;
    if (typeof stObj.reduceMotion === "boolean") State.settings.reduceMotion = stObj.reduceMotion;
    if (typeof stObj.pinCode === "string") {
      if (/^h_[0-9a-f]+$/.test(stObj.pinCode)) State.settings.pinCode = stObj.pinCode;
      else if (/^\d{4}$/.test(stObj.pinCode)) State.settings.pinCode = hashPin(stObj.pinCode);
      else if (stObj.pinCode === "") State.settings.pinCode = "";
    }
    if (["light", "warm", "dark", "amoled"].indexOf(stObj.surfaceTheme) !== -1) State.settings.surfaceTheme = stObj.surfaceTheme;
    if (["blue", "emerald", "violet", "amber", "rose", "slate"].indexOf(stObj.accentTheme) !== -1) State.settings.accentTheme = stObj.accentTheme;
    if (stObj.calendarMode === "gc" || stObj.calendarMode === "ec") State.settings.calendarMode = stObj.calendarMode;
  }

  function safeStorageGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function getStorageUsageKb() {
    try {
      var bytes = 0;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("ul_pos_") === 0) {
          var v = localStorage.getItem(k) || "";
          bytes += (k.length + v.length) * 2;
        }
      }
      return Math.round(bytes / 1024);
    } catch (e) {
      return 0;
    }
  }

  function safeStorageSet(key, val) {
    var payload = typeof val === "string" ? val : JSON.stringify(val);
    try {
      localStorage.setItem(key, payload);
      return true;
    } catch (e) {
      // Auto-reclaim space from oldest Undo snapshots so core data never fails to save
      if (key !== "ul_pos_safety_stack_v11" && key !== "ul_pos_safety_snap_v11") {
        try {
          var stack = safeStorageGet("ul_pos_safety_stack_v11", []);
          if (Array.isArray(stack) && stack.length > 1) {
            while (stack.length > 1) {
              stack.pop();
              try {
                localStorage.setItem("ul_pos_safety_stack_v11", JSON.stringify(stack));
                localStorage.setItem(key, payload);
                return true;
              } catch (retryErr) {}
            }
          }
          localStorage.removeItem("ul_pos_safety_stack_v11");
          localStorage.removeItem("ul_pos_safety_snap_v11");
          if (key !== "ul_pos_master_vault_v11") {
            localStorage.removeItem("ul_pos_master_vault_v11");
          }
          localStorage.setItem(key, payload);
          return true;
        } catch (finalErr) {
          return false;
        }
      }
      return false;
    }
  }

  function sanitizeProducts(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    arr.forEach(function(item) {
      if (!item || typeof item !== "object") return;
      var name = String(item.name || "").trim();
      if (!name) return;
      var pk = Math.max(1, parseInt(item.pack, 10) || 1);
      var pcP = sanitizePositiveNumber(item.pcPrice, 4);
      var ctnP = sanitizePositiveNumber(item.price, 2);
      if (pcP <= 0 && ctnP > 0) pcP = round4(ctnP / pk);
      if (pcP <= 0) return;
      out.push({
        id: Number(item.id) || generateUid(),
        name: name,
        category: item.category ? formatCategoryLabel(item.category) : "",
        pcPrice: pcP,
        price: round2(pcP * pk),
        pack: pk,
        unit: (item.unit === "pc" || item.unit === "doz") ? item.unit : "ctn",
        hidden: !!item.hidden
      });
    });
    return out;
  }

  function sanitizeHistory(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    arr.forEach(function(h) {
      if (!h || typeof h !== "object") return;
      var id = Number(h.id) || generateUid();
      var items = Array.isArray(h.items) ? h.items.filter(function(ln) {
        if (!ln || !ln.name) return false;
        var hasPcs = (typeof ln.pieces === "number" && isFinite(ln.pieces) && ln.pieces > 0);
        return hasPcs || sanitizePositiveNumber(ln.qty, 4) > 0;
      }).map(function(ln) {
        var q = sanitizePositiveNumber(ln.qty, 4);
        var p = sanitizePositiveNumber(ln.price, 4);
        var keyStr = String(ln.key || ("cus_" + generateUid()));
        var hasPcs = (typeof ln.pieces === "number" && isFinite(ln.pieces) && ln.pieces > 0);
        if (hasPcs || keyStr.indexOf("_csps") !== -1) {
          var itemPack = (ln.pack && parseInt(ln.pack, 10) > 0) ? parseInt(ln.pack, 10) : 1;
          var cspsStr = ln.csps !== undefined ? String(ln.csps) : String(q);
          var pcs = hasPcs ? Math.max(1, Math.round(ln.pieces)) : Math.max(1, parseCtnPcToPieces(cspsStr, itemPack));
          var tot = (ln.total !== undefined && sanitizePositiveNumber(ln.total, 2) > 0) ? sanitizePositiveNumber(ln.total, 2) : round2(pcs * p);
          var itemObj = {
            id: Number(ln.id) || generateUid(),
            key: keyStr,
            name: String(ln.name),
            price: p,
            pieces: pcs,
            csps: cspsStr,
            qty: parseFloat(cspsStr) || q,
            total: tot
          };
          if (ln.pack && parseInt(ln.pack, 10) > 0) itemObj.pack = parseInt(ln.pack, 10);
          return itemObj;
        }
        return {
          id: Number(ln.id) || generateUid(),
          key: keyStr,
          name: String(ln.name),
          price: p,
          qty: q,
          total: round2(q * p)
        };
      }) : [];
      var grand = round2(h.grand !== undefined ? sanitizePositiveNumber(h.grand, 2) : items.reduce(function(s, x) { return round2(s + x.total); }, 0));
      out.push({
        id: id,
        shop: String(h.shop || "Walk-in").trim() || "Walk-in",
        date: String(h.date || formatShortDate(id, true)),
        items: items,
        payments: Array.isArray(h.payments) ? h.payments.filter(function(pm) {
          return pm && typeof pm === "object" && sanitizePositiveNumber(pm.amount, 2) > 0;
        }).map(function(pm) {
          var cleanPm = {
            id: Number(pm.id) || generateUid(),
            type: pm.type === "Transfer" ? "Transfer" : "Cash",
            amount: sanitizePositiveNumber(pm.amount, 2)
          };
          if (pm.settledAt) cleanPm.settledAt = String(pm.settledAt);
          if (pm.settledDateKey && /^\d{4}-\d{2}-\d{2}$/.test(String(pm.settledDateKey))) {
            cleanPm.settledDateKey = String(pm.settledDateKey);
          }
          return cleanPm;
        }) : [],
        grand: grand,
        cash: sanitizePositiveNumber(h.cash, 2),
        transfer: sanitizePositiveNumber(h.transfer, 2),
        credit: sanitizePositiveNumber(h.credit, 2),
        bankRef: String(h.bankRef || "").trim()
      });
    });
    return out;
  }

  function sanitizeExpenses(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    arr.forEach(function(ex) {
      if (!ex || typeof ex !== "object") return;
      var amt = sanitizePositiveNumber(ex.amount, 2);
      if (amt <= 0) return;
      var id = Number(ex.id) || generateUid();
      out.push({
        id: id,
        category: String(ex.category || "Other"),
        desc: String(ex.desc || "").trim(),
        amount: amt,
        date: String(ex.date || formatShortDate(id, true))
      });
    });
    return out;
  }

  function sanitizeDailyStock(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    var clean = {};
    Object.keys(obj).forEach(function(dateKey) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
      var dayData = obj[dateKey];
      if (!dayData || typeof dayData !== "object") return;
      clean[dateKey] = {};
      Object.keys(dayData).forEach(function(pId) {
        var row = dayData[pId];
        if (!row || typeof row !== "object") return;
        var rawTRet = (row.tRet === null || row.tRet === undefined) ? "" : String(row.tRet).replace(/[^0-9.]/g, "").trim();
        clean[dateKey][pId] = {
          yRet: String(row.yRet !== undefined ? row.yRet : "0").replace(/[^0-9.]/g, "") || "0",
          tIss: String(row.tIss !== undefined ? row.tIss : "0").replace(/[^0-9.]/g, "") || "0",
          tRet: rawTRet
        };
      });
    });
    return clean;
  }

  function sanitizeDailyNotes(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    var clean = {};
    Object.keys(obj).forEach(function(dateKey) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
      var arr = obj[dateKey];
      if (!Array.isArray(arr)) return;
      var list = arr.filter(function(n) {
        return n && typeof n === "object" && String(n.text || "").trim().length > 0;
      }).map(function(n) {
        var validTags = ["Note", "Debt", "Stock", "Delivery"];
        var tagVal = validTags.indexOf(n.tag) !== -1 ? n.tag : "Note";
        var dueVal = (n.dueTime && /^\d{2}:\d{2}$/.test(String(n.dueTime))) ? String(n.dueTime) : "";
        return {
          id: Number(n.id) || generateUid(),
          text: String(n.text).trim(),
          done: !!n.done,
          tag: tagVal,
          urgent: !!n.urgent,
          pinned: !!n.pinned,
          dueTime: dueVal,
          ts: Number(n.ts) || Date.now()
        };
      });
      if (list.length > 0) clean[dateKey] = list;
    });
    return clean;
  }

  function getBackupJson() {
    return JSON.stringify({
      version: 11,
      exportedAt: new Date().toISOString(),
      products: State.products,
      history: State.history,
      expenses: State.expenses,
      dailyStock: State.dailyStock,
      dailyNotes: State.dailyNotes,
      bankSms: State.bankSms,
      settings: getExportableSettings()
    });
  }

  function hasStockActivityOnDate(dayObj) {
    if (!dayObj || typeof dayObj !== "object") return false;
    var keys = Object.keys(dayObj);
    for (var i = 0; i < keys.length; i++) {
      var r = dayObj[keys[i]];
      if (!r) continue;
      if (parseFloat(r.yRet) > 0 || parseFloat(r.tIss) > 0 || parseFloat(r.tRet) > 0) return true;
      if (String(r.yRet || "0") !== "0" || String(r.tIss || "0") !== "0" || (r.tRet !== "" && String(r.tRet || "0") !== "0")) return true;
    }
    return false;
  }

  function findPreviousStockDateKey(stockDate) {
    var candidates = Object.keys(State.dailyStock || {}).filter(function(d) {
      return d < stockDate && hasStockActivityOnDate(State.dailyStock[d]);
    }).sort().reverse();
    return candidates[0] || null;
  }

  function getAutoYRetForProduct(p, prevDateKey) {
    var pk = Math.max(1, (p && p.pack) || 1);
    if (State.settings && State.settings.autoPullYRet !== false && prevDateKey && State.dailyStock[prevDateKey] && State.dailyStock[prevDateKey][p.id]) {
      var prevPcs = parseCtnPcToPieces(State.dailyStock[prevDateKey][p.id].tRet, pk);
      return piecesToCtnPcInput(prevPcs, pk);
    }
    return "0";
  }

  function getEffectiveStockEntry(stockDate, p, prevDateKey) {
    var existingDay = State.dailyStock[stockDate];
    if (existingDay && existingDay[p.id]) return existingDay[p.id];
    return { yRet: getAutoYRetForProduct(p, prevDateKey), tIss: "0", tRet: "" };
  }

  function saveSafetySnapshot(reason) {
    var stack = safeStorageGet("ul_pos_safety_stack_v11", []);
    if (!Array.isArray(stack)) stack = [];
    var snap = {
      ts: Date.now(),
      reason: reason || "Snapshot",
      data: getBackupJson()
    };
    stack.unshift(snap);
    var maxSnaps = getStorageUsageKb() > 1200 ? 1 : 2;
    if (stack.length > maxSnaps) stack = stack.slice(0, maxSnaps);
    try { localStorage.removeItem("ul_pos_safety_snap_v11"); } catch (e) {}
    safeStorageSet("ul_pos_safety_stack_v11", stack);
  }

  function saveDraftStorage() {
    if (!_isHydrated) return;
    var shopEl = document.getElementById("inpShop");
    var refEl = document.getElementById("inpBankRef");
    var editEl = document.getElementById("editOrderId");
    safeStorageSet("ul_pos_draft_v11", {
      cart: State.cart,
      payments: State.currentPayments,
      shop: shopEl ? shopEl.value : "",
      bankRef: refEl ? refEl.value : "",
      editOrderId: editEl ? editEl.value : ""
    });
  }

  function saveStorage() {
    if (!_isHydrated) return;
    if (_saveStorageTimer) {
      clearTimeout(_saveStorageTimer);
      _saveStorageTimer = null;
    }
    var ok1 = safeStorageSet("ul_pos_prod_v11", State.products);
    var ok2 = safeStorageSet("ul_pos_hist_v11", State.history);
    var ok3 = safeStorageSet("ul_pos_exp_v11", State.expenses);
    var ok4 = safeStorageSet("ul_pos_stock_v11", State.dailyStock);
    var ok5 = safeStorageSet("ul_pos_notes_v11", State.dailyNotes);
    var okSms = safeStorageSet("ul_pos_sms_v11", State.bankSms);
    var ok6 = safeStorageSet("ul_pos_settings_v11", State.settings);
    safeStorageSet("ul_pos_calc_v11", { mem: State.calc.mem, tape: State.calc.tape });
    var saveTs = Date.now();
    var vaultPayload = {
      ts: saveTs,
      products: State.products,
      history: State.history,
      expenses: State.expenses,
      dailyStock: State.dailyStock,
      dailyNotes: State.dailyNotes,
      bankSms: State.bankSms,
      settings: getExportableSettings(),
      calc: { mem: State.calc.mem, tape: State.calc.tape }
    };
    if (!IdVault.isReady() && getStorageUsageKb() < 1800) {
      safeStorageSet("ul_pos_master_vault_v11", vaultPayload);
    } else if (IdVault.isReady()) {
      try { localStorage.removeItem("ul_pos_master_vault_v11"); } catch (e) {}
    }
    safeStorageSet("ul_pos_last_save_v11", String(saveTs));
    saveDraftStorage();
    IdVault.write(vaultPayload, function(idbOk) {
      updateSafetyStatusUI();
      if ((!ok1 || !ok2 || !ok3 || !ok4 || !ok5 || !okSms || !ok6) && !idbOk) {
        notify("Storage Full! Export Backup Now");
      } else if ((!ok2 || !ok3 || !ok4) && idbOk) {
        notify("Saved to IndexedDB Vault — Export Backup Soon");
      }
    });
    updateSafetyStatusUI();
  }

  var _saveStorageTimer = null;
  function debouncedSaveStorage(delayMs) {
    clearTimeout(_saveStorageTimer);
    _saveStorageTimer = setTimeout(function() {
      _saveStorageTimer = null;
      saveStorage();
    }, delayMs || 350);
  }

  function loadStorage() {
    var p = safeStorageGet("ul_pos_prod_v11", null);
    var h = safeStorageGet("ul_pos_hist_v11", null);
    var e = safeStorageGet("ul_pos_exp_v11", null);
    var s = safeStorageGet("ul_pos_stock_v11", null);
    var n = safeStorageGet("ul_pos_notes_v11", null);
    var sm = safeStorageGet("ul_pos_sms_v11", null);
    var d = safeStorageGet("ul_pos_draft_v11", null);
    var c = safeStorageGet("ul_pos_calc_v11", null);
    var t = "light";
    try { t = localStorage.getItem("ul_pos_theme_v11") || "light"; } catch (err) {}

    if (Array.isArray(p)) {
      var parsedP = sanitizeProducts(p);
      if (parsedP.length > 0 || p.length === 0) State.products = parsedP;
    }
    if (Array.isArray(h)) State.history = sanitizeHistory(h);
    if (Array.isArray(e)) State.expenses = sanitizeExpenses(e);
    if (s && typeof s === "object") State.dailyStock = sanitizeDailyStock(s);
    if (n && typeof n === "object") State.dailyNotes = sanitizeDailyNotes(n);
    if (Array.isArray(sm)) State.bankSms = sanitizeBankSms(sm);
    var st = safeStorageGet("ul_pos_settings_v11", null);
    applySettingsObject(st);

    if (d && typeof d === "object") {
      if (Array.isArray(d.cart)) State.cart = normalizeCartItems(d.cart);
      if (Array.isArray(d.payments)) {
        State.currentPayments = d.payments.filter(function(pm) {
          return pm && typeof pm === "object" && sanitizePositiveNumber(pm.amount, 2) > 0;
        }).map(function(pm) {
          var cleanPm = {
            id: Number(pm.id) || generateUid(),
            type: pm.type === "Transfer" ? "Transfer" : "Cash",
            amount: sanitizePositiveNumber(pm.amount, 2)
          };
          if (pm.settledAt) cleanPm.settledAt = String(pm.settledAt);
          if (pm.settledDateKey && /^\d{4}-\d{2}-\d{2}$/.test(String(pm.settledDateKey))) {
            cleanPm.settledDateKey = String(pm.settledDateKey);
          }
          return cleanPm;
        });
      }
      if (d.shop) document.getElementById("inpShop").value = d.shop;
      if (d.bankRef) document.getElementById("inpBankRef").value = d.bankRef;
      if (d.editOrderId) document.getElementById("editOrderId").value = d.editOrderId;
    }

    if (c && typeof c === "object") {
      if (typeof c.mem === "number" && isFinite(c.mem)) State.calc.mem = c.mem;
      if (Array.isArray(c.tape)) State.calc.tape = c.tape.slice(0, 25);
    }

    var vault = safeStorageGet("ul_pos_master_vault_v11", null);
    if (vault && typeof vault === "object") {
      if (!Array.isArray(p) && Array.isArray(vault.products)) State.products = sanitizeProducts(vault.products);
      if (!Array.isArray(h) && Array.isArray(vault.history)) State.history = sanitizeHistory(vault.history);
      if (!Array.isArray(e) && Array.isArray(vault.expenses)) State.expenses = sanitizeExpenses(vault.expenses);
      if (!s && vault.dailyStock) State.dailyStock = sanitizeDailyStock(vault.dailyStock);
      if (!n && vault.dailyNotes) State.dailyNotes = sanitizeDailyNotes(vault.dailyNotes);
      if (!Array.isArray(sm) && Array.isArray(vault.bankSms)) State.bankSms = sanitizeBankSms(vault.bankSms);
      if (!st && vault.settings && typeof vault.settings === "object") {
        applySettingsObject(vault.settings);
      }
    }

    if (State.products.length > 0) State.activeProdId = State.products[0].id;
    if (!st || !st.surfaceTheme) {
      State.settings.surfaceTheme = (t === "dark") ? "dark" : "light";
    }
    applyAppTheme(State.settings.surfaceTheme === "dark" || State.settings.surfaceTheme === "amoled");
    document.body.classList.toggle("reduce-motion", !!State.settings.reduceMotion);
    State.history.forEach(function(h) { if (h && Number(h.id) > _lastGeneratedUid) _lastGeneratedUid = Number(h.id); });
    State.expenses.forEach(function(ex) { if (ex && Number(ex.id) > _lastGeneratedUid) _lastGeneratedUid = Number(ex.id); });
    (State.bankSms || []).forEach(function(sRec) { if (sRec && Number(sRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(sRec.id); });
    _isHydrated = true;

    var localLastSaveTs = 0;
    try { localLastSaveTs = parseInt(localStorage.getItem("ul_pos_last_save_v11") || "0", 10) || 0; } catch (err) {}
    IdVault.read(function(mirror) {
      updateSafetyStatusUI();
      if (!mirror || typeof mirror !== "object") return;
      var mirrorTs = Number(mirror.ts) || 0;
      var hasMirrorData = (Array.isArray(mirror.history) && mirror.history.length > 0)
        || (Array.isArray(mirror.expenses) && mirror.expenses.length > 0)
        || (Array.isArray(mirror.bankSms) && mirror.bankSms.length > 0);
      var localEmpty = State.history.length === 0 && State.expenses.length === 0 && State.bankSms.length === 0;
      var idbIsNewer = mirrorTs > localLastSaveTs + 500 && hasMirrorData;
      if ((localEmpty && hasMirrorData && localLastSaveTs === 0) || idbIsNewer) {
        if (Array.isArray(mirror.products) && mirror.products.length > 0) State.products = sanitizeProducts(mirror.products);
        if (Array.isArray(mirror.history)) State.history = sanitizeHistory(mirror.history);
        if (Array.isArray(mirror.expenses)) State.expenses = sanitizeExpenses(mirror.expenses);
        if (mirror.dailyStock) State.dailyStock = sanitizeDailyStock(mirror.dailyStock);
        if (mirror.dailyNotes) State.dailyNotes = sanitizeDailyNotes(mirror.dailyNotes);
        if (Array.isArray(mirror.bankSms)) State.bankSms = sanitizeBankSms(mirror.bankSms);
        if (mirror.settings) applySettingsObject(mirror.settings);
        if (mirror.calc && typeof mirror.calc === "object") {
          if (typeof mirror.calc.mem === "number" && isFinite(mirror.calc.mem)) State.calc.mem = mirror.calc.mem;
          if (Array.isArray(mirror.calc.tape)) State.calc.tape = mirror.calc.tape.slice(0, 25);
        }
        State.history.forEach(function(hRec) { if (hRec && Number(hRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(hRec.id); });
        State.expenses.forEach(function(exRec) { if (exRec && Number(exRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(exRec.id); });
        (State.bankSms || []).forEach(function(sRec) { if (sRec && Number(sRec.id) > _lastGeneratedUid) _lastGeneratedUid = Number(sRec.id); });
        render();
        updateCalcUI();
        updateSafetyStatusUI();
        notify(localEmpty ? "Recovered from IndexedDB Vault" : "Synced latest data from Vault");
      }
    });
    try {
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(function() {});
      }
    } catch (err) {}
  }

