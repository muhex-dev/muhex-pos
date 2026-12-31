  function bindCalcAndGlobalEvents() {
    // Calculator bindings
    document.getElementById("btnOledHistory").onclick = function(e) {
      e.stopPropagation();
      playIconAnim(this, 540);
      var d = document.getElementById("oledHistDrawer");
      var isOpen = d.classList.contains("open");
      closeOledDrawers();
      if (!isOpen) { d.classList.add("open"); this.classList.add("active"); }
    };

    var btnUndoEl = document.getElementById("btnOledUndo");
    if (btnUndoEl) {
      btnUndoEl.onclick = function(e) {
        e.stopPropagation();
        closeOledDrawers();
        undoCalcEdit();
      };
    }

    document.getElementById("oledDisplayArea").onclick = function(e) {
      closeOledDrawers();
      if (!State.calc.exp) return;
      var ch = e.target.closest(".calc-ch, .calc-comma");
      var mainEl = document.getElementById("calcMain");
      if (ch && mainEl && mainEl.contains(ch)) {
        var idx = parseInt(ch.getAttribute("data-i"), 10);
        if (!isNaN(idx)) {
          if (ch.classList.contains("calc-comma")) {
            State.calc.cursor = idx;
          } else {
            var rect = ch.getBoundingClientRect();
            State.calc.cursor = (e.clientX < rect.left + rect.width / 2) ? idx : (idx + 1);
          }
          if (State.calc.isEvaluated) State.calc.isEvaluated = false;
          updateCalcUI();
          return;
        }
      }
      if (e.target.closest("#calcMain")) {
        var spans = mainEl.querySelectorAll(".calc-ch");
        if (spans.length > 0) {
          var firstRect = spans[0].getBoundingClientRect();
          State.calc.cursor = (e.clientX < firstRect.left) ? 0 : State.calc.exp.length;
        } else {
          State.calc.cursor = State.calc.exp.length;
        }
        if (State.calc.isEvaluated) State.calc.isEvaluated = false;
        updateCalcUI();
      }
    };

    document.getElementById("padKeys").onclick = function(e) {
      closeOledDrawers();
      var btn = e.target.closest(".oled-key");
      if (!btn) return;
      var k = btn.getAttribute("data-k");
      if (!k) return;

      if (k === "C") {
        if (State.calc.exp || State.calc.isEvaluated) pushCalcUndo();
        State.calc.exp = "";
        State.calc.ans = "";
        State.calc.cursor = 0;
        State.calc.isEvaluated = false;
      } else if (k === "BKS") {
        if (State.calc.isEvaluated) {
          pushCalcUndo();
          State.calc.isEvaluated = false;
          if (State.calc.exp.length > 0) {
            State.calc.exp = State.calc.exp.slice(0, -1);
            State.calc.cursor = State.calc.exp.length;
          }
        } else {
          var delPos = getCalcCursor();
          if (delPos > 0) {
            pushCalcUndo();
            State.calc.exp = State.calc.exp.slice(0, delPos - 1) + State.calc.exp.slice(delPos);
            State.calc.cursor = delPos - 1;
          }
        }
      } else if (k === "=") {
        var finalRes = evaluateCalcString(State.calc.exp);
        if (finalRes !== null) {
          pushCalcUndo();
          pushCalcTape(State.calc.exp, finalRes);
          State.calc.ans = finalRes;
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = true;
        } else if (State.calc.lastError === "div0") {
          notify("Can't divide by 0");
        }
      } else if (k === "()") {
        pushCalcUndo();
        if (State.calc.isEvaluated) {
          State.calc.exp = "(" + String(State.calc.ans || 0);
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = false;
        } else {
          var pPos = getCalcCursor();
          var pBefore = State.calc.exp.slice(0, pPos);
          var pAfter = State.calc.exp.slice(pPos);
          var openCnt = (pBefore.match(/\(/g) || []).length;
          var closeCnt = (pBefore.match(/\)/g) || []).length;
          var lastCh = pBefore.slice(-1);
          var pIns = "(";
          if (openCnt > closeCnt && /[0-9\)%]/.test(lastCh)) pIns = ")";
          else if (/[0-9\)%]/.test(lastCh)) pIns = "*(";
          State.calc.exp = pBefore + pIns + pAfter;
          State.calc.cursor = pPos + pIns.length;
        }
      } else {
        pushCalcUndo();
        if (State.calc.isEvaluated) {
          if (/[0-9]/.test(k)) State.calc.exp = k;
          else if (k === ".") State.calc.exp = "0.";
          else if (["+", "-", "*", "/", "%"].indexOf(k) !== -1) State.calc.exp = String(State.calc.ans) + k;
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = false;
        } else {
          var cPos = getCalcCursor();
          var before = State.calc.exp.slice(0, cPos);
          var after = State.calc.exp.slice(cPos);
          var last = before.slice(-1);
          if (k === ".") {
            var leftNum = (before.match(/\d*\.?\d*$/) || [""])[0];
            var rightNum = (after.match(/^\d*\.?\d*/) || [""])[0];
            if ((leftNum + rightNum).indexOf(".") === -1) {
              var dotIns = /[0-9]/.test(last) ? "." : "0.";
              State.calc.exp = before + dotIns + after;
              State.calc.cursor = cPos + dotIns.length;
            }
          } else if (k === "%") {
            if (/[0-9\)]/.test(last)) {
              State.calc.exp = before + "%" + after;
              State.calc.cursor = cPos + 1;
            }
          } else if (["+", "-", "*", "/"].indexOf(k) !== -1) {
            if (["+", "-", "*", "/"].indexOf(last) !== -1) {
              State.calc.exp = before.slice(0, -1) + k + after;
              State.calc.cursor = cPos;
            } else if (before || k === "-") {
              State.calc.exp = before + k + after;
              State.calc.cursor = cPos + 1;
            }
          } else {
            var digitIns = (last === "%" || last === ")") ? ("*" + k) : k;
            State.calc.exp = before + digitIns + after;
            State.calc.cursor = cPos + digitIns.length;
          }
        }
      }
      updateCalcUI();
    };

    document.getElementById("btnClearTape").onclick = function() {
      requireConfirmation(this, "Clear?", function() {
        State.calc.tape = [];
        safeStorageSet("ul_pos_calc_v11", { mem: State.calc.mem, tape: State.calc.tape });
        renderCalcTape();
        notify("Cleared");
      });
    };

    bindDatePickerEvents();


    // Enter-key ergonomics across forms
    ["expAmt", "expDesc"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            document.getElementById("btnAddExp").click();
          }
        });
      }
    });

    ["cusName", "cusPrice", "cusQty"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            if (id === "cusName") document.getElementById("cusPrice").focus();
            else document.getElementById("btnAddCustom").click();
          }
        });
      }
    });

    ["skuName", "skuCategory", "skuPrice", "skuPack"].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("keydown", function(e) {
          if (e.key === "Enter") {
            e.preventDefault();
            if (id === "skuName") document.getElementById("skuPrice").focus();
            else document.getElementById("btnSaveSku").click();
          }
        });
      }
    });

    document.getElementById("inpUniQty").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        this.blur();
      }
    });

    document.getElementById("payAmountInput").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("btnAddCashPay").click();
      }
    });

    document.getElementById("inpShop").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("btnSaveOrder").click();
      }
    });

    document.addEventListener("keydown", function(e) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      var inField = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");

      if (e.key === "Escape") {
        var cModal = document.getElementById("appConfirmModal");
        if (cModal && cModal.classList.contains("open")) { closeConfirmModal(); return; }
        var clModal = document.getElementById("cloudRestoreModal");
        if (clModal && clModal.classList.contains("open")) { clModal.classList.remove("open"); return; }
        if (typeof isDatePickerOpen === "function" && isDatePickerOpen()) { closeDatePicker(); return; }
        if (State.payExpanded) { togglePayDrawer(false); return; }
        var expBox = document.getElementById("expenseFormBox");
        if (expBox && expBox.style.display !== "none") { expBox.style.display = "none"; return; }
        var cmdBar = document.getElementById("posCmdBar");
        if (cmdBar && cmdBar.classList.contains("mode-active")) { setCmdMode("default"); return; }
        closeOledDrawers();
        return;
      }

      if (!inField && document.body.classList.contains("on-calc-tab")) {
        if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
          e.preventDefault();
          undoCalcEdit();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
          e.preventDefault();
          if (State.calc.isEvaluated) State.calc.isEvaluated = false;
          var curIdx = getCalcCursor();
          if (e.key === "ArrowLeft") State.calc.cursor = Math.max(0, curIdx - 1);
          else if (e.key === "ArrowRight") State.calc.cursor = Math.min(State.calc.exp.length, curIdx + 1);
          else if (e.key === "Home") State.calc.cursor = 0;
          else if (e.key === "End") State.calc.cursor = State.calc.exp.length;
          updateCalcUI();
          return;
        }
        var keyMap = {
          "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
          "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
          ".": ".", "+": "+", "-": "-", "*": "*", "/": "/", "%": "%",
          "Enter": "=", "=": "=", "Backspace": "BKS", "Delete": "C", "c": "C", "C": "C",
          "(": "()", ")": "()"
        };
        var mapped = keyMap[e.key];
        if (mapped) {
          e.preventDefault();
          var targetKey = document.querySelector('#padKeys .oled-key[data-k="' + mapped + '"]');
          if (targetKey) targetKey.click();
        }
      }
    });

    window.addEventListener("pagehide", saveStorage);
    window.addEventListener("beforeunload", saveStorage);
    document.addEventListener("visibilitychange", function() {
      if (document.visibilityState === "hidden") saveStorage();
    });
    window.addEventListener("error", function() {
      try { saveStorage(); } catch (err) {}
    });
    window.addEventListener("resize", syncNavGlowBar);
    window.addEventListener("storage", function(ev) {
      if (ev && ev.key === "ul_pos_last_save_v11") {
        var p = safeStorageGet("ul_pos_prod_v11", null);
        var h = safeStorageGet("ul_pos_hist_v11", null);
        var e = safeStorageGet("ul_pos_exp_v11", null);
        var s = safeStorageGet("ul_pos_stock_v11", null);
        var n = safeStorageGet("ul_pos_notes_v11", null);
        var sm = safeStorageGet("ul_pos_sms_v11", null);
        var st = safeStorageGet("ul_pos_settings_v11", null);
        if (Array.isArray(p)) State.products = sanitizeProducts(p);
        if (Array.isArray(h)) State.history = sanitizeHistory(h);
        if (Array.isArray(e)) State.expenses = sanitizeExpenses(e);
        if (s && typeof s === "object") State.dailyStock = sanitizeDailyStock(s);
        if (n && typeof n === "object") State.dailyNotes = sanitizeDailyNotes(n);
        if (Array.isArray(sm)) State.bankSms = sanitizeBankSms(sm);
        if (st) applySettingsObject(st);
        render();
      }
    });


  }

  function bindEvents() {
    bindSettingsAndModalEvents();
    bindNavDashboardAndHistoryEvents();
    bindStockEvents();
    bindPosEvents();
    bindCatalogBackupEvents();
    bindCalcAndGlobalEvents();
  }

