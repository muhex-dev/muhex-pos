  /* ==========================================================================
     5. CALCULATOR ENGINE
     ========================================================================== */
  function fmtCalc(num) {
    if (num === "" || num === null || num === undefined || isNaN(num)) return "0";
    var n = Number(num);
    if (!isFinite(n)) return "Error";
    return parseFloat(n.toFixed(8)).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 8 });
  }

  function formatPrettyExpression(raw) {
    if (!raw) return "";
    return raw.replace(/(\d+)(\.\d*)?/g, function(_, intPart, decPart) {
      return Number(intPart).toLocaleString("en-US") + (decPart || "");
    }).replace(/\*/g, "×").replace(/\//g, "÷").replace(/\+/g, "+").replace(/\-/g, "−");
  }

  function evaluateCalcString(expr) {
    if (State && State.calc) State.calc.lastError = "";
    if (!expr) return null;
    try {
      var safeStr = String(expr).replace(/[\+\-\*\/\.\(]+$/, "").trim();
      if (!safeStr) return null;
      if (!/^[0-9+\-*/().%√\s]+$/.test(safeStr)) return null;
      var open = (safeStr.match(/\(/g) || []).length;
      var close = (safeStr.match(/\)/g) || []).length;
      if (close > open) return null;
      for (var i = 0; i < open - close; i++) safeStr += ")";
      var tokens = safeStr.match(/\d*\.?\d+|[+\-*/()%√]/g);
      if (!tokens || tokens.length === 0) return null;
      if (tokens.join("") !== safeStr.replace(/\s+/g, "")) return null;
      var pos = 0;
      var sawDivZero = false;
      function resolvePct(node) {
        return node.isPct ? (node.val / 100) : node.val;
      }
      function parseExpr() {
        var leftNode = parseTerm();
        var left = resolvePct(leftNode);
        while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
          var op = tokens[pos++];
          var rightNode = parseTerm();
          var right = rightNode.isPct ? (left * rightNode.val / 100) : rightNode.val;
          left = op === "+" ? left + right : left - right;
        }
        return left;
      }
      function parseTerm() {
        var leftNode = parseUnary();
        var hadMulDiv = false;
        var left = leftNode.val;
        while (pos < tokens.length) {
          var tok = tokens[pos];
          if (tok === "*" || tok === "/") {
            if (!hadMulDiv) {
              left = resolvePct(leftNode);
              hadMulDiv = true;
            }
            pos++;
            var rightNode = parseUnary();
            var right = resolvePct(rightNode);
            if (tok === "/" && right === 0) sawDivZero = true;
            left = tok === "*" ? left * right : left / right;
          } else if (tok === "(" || tok === "√") {
            if (!hadMulDiv) {
              left = resolvePct(leftNode);
              hadMulDiv = true;
            }
            var impRight = parseUnary();
            left = left * resolvePct(impRight);
          } else {
            break;
          }
        }
        return hadMulDiv ? { val: left, isPct: false } : leftNode;
      }
      function parseUnary() {
        if (tokens[pos] === "+") { pos++; return parseUnary(); }
        if (tokens[pos] === "-") {
          pos++;
          var innerU = parseUnary();
          return { val: -innerU.val, isPct: innerU.isPct };
        }
        return parsePostfix();
      }
      function parsePostfix() {
        var val = parsePrimary();
        var isPct = false;
        while (pos < tokens.length && tokens[pos] === "%") {
          pos++;
          if (isPct) val = val / 100;
          else isPct = true;
        }
        return { val: val, isPct: isPct };
      }
      function parsePrimary() {
        var tok = tokens[pos];
        if (tok === "√") {
          pos++;
          if (tokens[pos] === "(") {
            pos++;
            var innerRoot = parseExpr();
            if (tokens[pos] === ")") pos++;
            return Math.sqrt(innerRoot);
          }
          return Math.sqrt(resolvePct(parseUnary()));
        }
        if (tok === "(") {
          pos++;
          var val = parseExpr();
          if (tokens[pos] === ")") pos++;
          return val;
        }
        if (!tok || !/^\d*\.?\d+$/.test(tok) || tok === ".") return NaN;
        pos++;
        var num = parseFloat(tok);
        return isNaN(num) ? NaN : num;
      }
      var res = parseExpr();
      if (pos !== tokens.length) return null;
      if (sawDivZero || !isFinite(res)) {
        if (sawDivZero && State && State.calc) State.calc.lastError = "div0";
        return null;
      }
      if (res !== undefined && !isNaN(res)) {
        return parseFloat(Number(res).toFixed(8));
      }
    } catch (e) {}
    return null;
  }

  function renderCalcTape() {
    var strip = document.getElementById("calcTapeStrip");
    if (!strip) return;
    if (State.calc.tape.length === 0) {
      strip.innerHTML = '<div style="font-size:11px; color:var(--calc-sub); text-align:center; padding:12px;">Empty</div>';
      return;
    }
    strip.innerHTML = "";
    State.calc.tape.forEach(function(entry) {
      var row = document.createElement("div");
      row.className = "oled-tape-item";
      row.innerHTML = '<div class="t-exp">' + escHtml(entry.expr) + '</div><div class="t-ans">= ' + fmtCalc(entry.ans) + "</div>";
      row.onclick = function(ev) {
        pushCalcUndo();
        var clickedExp = ev.target && ev.target.closest(".t-exp");
        if (clickedExp && entry.rawExpr) {
          State.calc.exp = String(entry.rawExpr);
          State.calc.cursor = State.calc.exp.length;
          State.calc.isEvaluated = false;
          notify("Editing expression");
        } else {
          State.calc.exp = String(entry.ans);
          State.calc.cursor = State.calc.exp.length;
          State.calc.ans = entry.ans;
          State.calc.isEvaluated = false;
          notify("Loaded");
        }
        document.getElementById("oledHistDrawer").classList.remove("open");
        document.getElementById("btnOledHistory").classList.remove("active");
        updateCalcUI();
      };
      strip.appendChild(row);
    });
  }

  function pushCalcTape(exprStr, ansVal) {
    var pretty = formatPrettyExpression(exprStr);
    if (!pretty) return;
    State.calc.tape.unshift({ expr: pretty, rawExpr: String(exprStr || ""), ans: ansVal });
    if (State.calc.tape.length > 25) State.calc.tape.pop();
    safeStorageSet("ul_pos_calc_v11", { mem: State.calc.mem, tape: State.calc.tape });
    renderCalcTape();
  }

  function getCalcCursor() {
    var len = State.calc.exp.length;
    if (typeof State.calc.cursor !== "number" || isNaN(State.calc.cursor)) return len;
    if (State.calc.cursor < 0) return 0;
    if (State.calc.cursor > len) return len;
    return State.calc.cursor;
  }

  function pushCalcUndo() {
    if (!Array.isArray(State.calc.undoStack)) State.calc.undoStack = [];
    var snap = {
      exp: State.calc.exp,
      ans: State.calc.ans,
      isEvaluated: State.calc.isEvaluated,
      cursor: getCalcCursor()
    };
    var prev = State.calc.undoStack[State.calc.undoStack.length - 1];
    if (prev && prev.exp === snap.exp && prev.isEvaluated === snap.isEvaluated && prev.cursor === snap.cursor) return;
    State.calc.undoStack.push(snap);
    if (State.calc.undoStack.length > 30) State.calc.undoStack.shift();
  }

  function undoCalcEdit() {
    if (!Array.isArray(State.calc.undoStack) || State.calc.undoStack.length === 0) return;
    var snap = State.calc.undoStack.pop();
    State.calc.exp = snap.exp;
    State.calc.ans = snap.ans;
    State.calc.isEvaluated = snap.isEvaluated;
    State.calc.cursor = snap.cursor;
    updateCalcUI();
  }

  function buildCalcDisplayHtml(raw, cursorPos, showCaret) {
    if (!raw) {
      return showCaret ? '<span class="calc-ch" data-i="0" style="opacity:0.55">0</span><span class="calc-caret"></span>' : "0";
    }
    var parts = [];
    var caret = '<span class="calc-caret"></span>';
    var re = /\d+(?:\.\d*)?|./g;
    var m;
    while ((m = re.exec(raw)) !== null) {
      var tok = m[0];
      var start = m.index;
      if (/^\d/.test(tok)) {
        var dotIdx = tok.indexOf(".");
        var intPart = dotIdx === -1 ? tok : tok.slice(0, dotIdx);
        var decPart = dotIdx === -1 ? "" : tok.slice(dotIdx);
        for (var j = 0; j < intPart.length; j++) {
          var idx = start + j;
          if (showCaret && cursorPos === idx) parts.push(caret);
          if (j > 0 && (intPart.length - j) % 3 === 0) {
            parts.push('<span class="calc-comma" data-i="' + idx + '">,</span>');
          }
          parts.push('<span class="calc-ch" data-i="' + idx + '">' + intPart.charAt(j) + "</span>");
        }
        for (var d = 0; d < decPart.length; d++) {
          var dIdx = start + intPart.length + d;
          if (showCaret && cursorPos === dIdx) parts.push(caret);
          parts.push('<span class="calc-ch" data-i="' + dIdx + '">' + decPart.charAt(d) + "</span>");
        }
      } else {
        if (showCaret && cursorPos === start) parts.push(caret);
        var sym = tok === "*" ? "×" : (tok === "/" ? "÷" : (tok === "-" ? "−" : tok));
        var isOp = /[+\-*\/%()√]/.test(tok);
        parts.push('<span class="calc-ch' + (isOp ? " calc-op" : "") + '" data-i="' + start + '">' + escHtml(sym) + "</span>");
      }
    }
    if (showCaret && cursorPos >= raw.length) parts.push(caret);
    return parts.join("");
  }

  function updateCalcUI() {
    var mainEl = document.getElementById("calcMain");
    var subEl = document.getElementById("calcSub");
    var undoBtn = document.getElementById("btnOledUndo");
    if (undoBtn) undoBtn.disabled = !(State.calc.undoStack && State.calc.undoStack.length > 0);
    var cur = getCalcCursor();
    State.calc.cursor = cur;

    if (State.calc.isEvaluated) {
      mainEl.innerHTML = buildCalcDisplayHtml(State.calc.exp, cur, false);
      mainEl.classList.add("is-evaluated");
      subEl.textContent = fmtCalc(State.calc.ans);
      subEl.classList.add("is-final");
    } else {
      mainEl.innerHTML = buildCalcDisplayHtml(State.calc.exp, cur, !!State.calc.exp);
      mainEl.classList.remove("is-evaluated");
      subEl.classList.remove("is-final");
      var hasOperator = /[\+\-\*\/%\(\)√]/.test(State.calc.exp.replace(/^-/, ""));
      var liveRes = evaluateCalcString(State.calc.exp);
      if (State.calc.exp && liveRes !== null) {
        State.calc.ans = liveRes;
        subEl.textContent = hasOperator ? fmtCalc(liveRes) : "";
      } else {
        subEl.textContent = "";
        State.calc.ans = "";
      }
    }
    if (cur >= State.calc.exp.length) mainEl.scrollTop = mainEl.scrollHeight;
    renderCalcTape();
  }

  function closeOledDrawers() {
    document.getElementById("oledHistDrawer").classList.remove("open");
    document.getElementById("btnOledHistory").classList.remove("active");
  }

