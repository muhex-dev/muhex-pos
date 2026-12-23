(function() {
  var sheet = document.getElementById('stockKeypadSheet');
  var skuLbl = document.getElementById('skpSkuName');
  var fieldPill = document.getElementById('skpFieldPill');
  var btnPrev = document.getElementById('skpBtnPrev');
  var btnNext = sheet ? sheet.querySelector('button[data-sk="NEXT"]') : null;
  if (!sheet) return;

  var activeInp = null;
  var activeView = null;
  var replaceFirst = true;
  var systemKbTarget = null;
  var buf = '';

  var FIELD_META = {
    yRet: { label: 'Y. Return', cls: '' },
    tIss: { label: 'T. Issue', cls: 'f-tiss' },
    tRet: { label: 'T. Return', cls: 'f-tret' },
    expAmt: { label: 'Expense', cls: 'f-tret', title: 'Amount' },
    cusPrice: { label: 'Custom', cls: '', title: 'Unit Price' },
    cusQty: { label: 'Custom', cls: 'f-tiss', title: 'Quantity' },
    inpUniQty: { label: 'POS Qty', cls: 'f-tiss', title: 'cs.ps' },
    payAmountInput: { label: 'Payment', cls: 'f-pay', title: 'Split Amount' },
    skuPrice: { label: 'Catalog', cls: 'f-pay', title: 'Piece Price' },
    skuPack: { label: 'Catalog', cls: 'f-tiss', title: 'Pack Size', intOnly: true },
    inpSettingDailyTarget: { label: 'Settings', cls: 'f-pay', title: 'Daily Target' },
    inpSettingPin: { label: 'Security', cls: 'f-tret', title: '4-Digit PIN', intOnly: true, maxLen: 4, isPin: true }
  };

  function isNumericTarget(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    if (el.disabled) return false;
    if (el.classList.contains('st-inp-box')) return true;
    if (el.id && FIELD_META[el.id]) return true;
    var tp = (el.type || '').toLowerCase();
    var im = (el.getAttribute('inputmode') || '').toLowerCase();
    if (tp === 'number' || im === 'decimal' || im === 'numeric') return true;
    return false;
  }

  function getMeta(inp) {
    if (!inp) return { label: 'Number', cls: '', title: '' };
    if (inp.classList.contains('st-inp-box')) {
      var fk = inp.getAttribute('data-stock-field') || 'tRet';
      var base = FIELD_META[fk] || { label: fk, cls: '' };
      var card = inp.closest('.stock-sku-card');
      var nameEl = card ? card.querySelector('.stock-sku-title, .st-sku-name, .stock-sku-name, strong') : null;
      return {
        label: base.label,
        cls: base.cls,
        title: nameEl ? nameEl.textContent.trim() : 'SKU',
        isStock: true,
        stockField: fk
      };
    }
    if (inp.id && FIELD_META[inp.id]) return FIELD_META[inp.id];
    return { label: 'Value', cls: '', title: inp.placeholder || 'Enter number' };
  }

  function updateHeaderDisplay() {
    if (!activeInp || !skuLbl) return;
    var meta = getMeta(activeInp);
    if (meta.isStock) {
      skuLbl.textContent = meta.title + (buf !== '' ? (' • ' + buf) : '');
    } else if (meta.isPin) {
      skuLbl.textContent = meta.title + (buf ? (' • ' + '•'.repeat(buf.length)) : '');
    } else {
      skuLbl.textContent = meta.title + (buf !== '' ? (' • ' + buf) : '');
    }
  }

  function ensureInputVisibleAboveKeypad(inp) {
    if (!inp) return;
    var sheetH = sheet.offsetHeight || 272;
    document.documentElement.style.setProperty('--skp-h', sheetH + 'px');

    // If input is inside the fixed POS pay drawer, lift the drawer cleanly above the keypad
    var inPay = !!inp.closest('#paySection');
    document.body.classList.toggle('skp-pay-lift', inPay);
    if (inPay) return;

    // Otherwise scroll the active view so the target card/input sits comfortably above the keypad
    var targetEl = inp.closest('.stock-sku-card, .exp-drawer-box, .setting-row, .box') || inp;
    var scroller = inp.closest('.view') || document.scrollingElement || document.documentElement;
    setTimeout(function() {
      if (!targetEl || !document.body.contains(targetEl)) return;
      var rect = targetEl.getBoundingClientRect();
      var safeTop = 68;
      var safeBottom = window.innerHeight - (sheet.offsetHeight || 272) - 18;
      if (rect.bottom > safeBottom) {
        var deltaDown = rect.bottom - safeBottom;
        if (scroller && scroller.scrollBy) {
          scroller.scrollBy({ top: deltaDown, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: deltaDown, behavior: 'smooth' });
        }
      } else if (rect.top < safeTop) {
        var deltaUp = rect.top - safeTop;
        if (scroller && scroller.scrollBy) {
          scroller.scrollBy({ top: deltaUp, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: deltaUp, behavior: 'smooth' });
        }
      }
    }, 35);
  }

  function bindInput(inp) {
    if (activeInp && activeInp !== inp) {
      activeInp.classList.remove('skp-active-inp');
      try { activeInp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }
    if (activeView) activeView.classList.remove('keypad-open');

    // Dismiss any previously focused system keyboard cleanly
    if (document.activeElement && document.activeElement !== document.body && document.activeElement !== inp) {
      try { document.activeElement.blur(); } catch (e) {}
    }

    var wasClosed = !sheet.classList.contains('open');
    activeInp = inp;
    replaceFirst = true;
    buf = String(inp.value || '');

    var meta = getMeta(inp);
    inp.classList.add('skp-active-inp');

    if (fieldPill) {
      fieldPill.textContent = meta.label;
      fieldPill.className = 'skp-pill' + (meta.cls ? (' ' + meta.cls) : '');
    }
    if (btnPrev) btnPrev.style.display = meta.isStock ? 'inline-flex' : 'none';
    if (btnNext) {
      btnNext.innerHTML = meta.isStock
        ? '<span>Next</span><svg class="ui-ico ui-ico-md" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>'
        : '<span>Done</span><svg class="ui-ico ui-ico-md" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    }
    updateHeaderDisplay();

    activeView = inp.closest('.view');
    if (activeView) activeView.classList.add('keypad-open');
    document.body.classList.add('skp-open');
    sheet.classList.add('open');

    ensureInputVisibleAboveKeypad(inp);
  }

  function closeKeypad(commitChange, fromPopState) {
    if (!sheet.classList.contains('open') && !activeInp) return;

    if (activeInp) {
      activeInp.classList.remove('skp-active-inp');
      if (commitChange) {
        try { activeInp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      }
      activeInp = null;
    }
    if (activeView) {
      activeView.classList.remove('keypad-open');
      activeView = null;
    }
    document.body.classList.remove('skp-pay-lift');
    document.body.classList.remove('skp-open');
    sheet.classList.remove('open');

  }

  function applyBuffer(inp, newBuf) {
    buf = newBuf;
    var isNumType = (inp.type || '').toLowerCase() === 'number';
    if (isNumType && newBuf.endsWith('.')) {
      inp.value = newBuf.slice(0, -1);
    } else {
      inp.value = newBuf;
    }
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    updateHeaderDisplay();
  }

  function jumpStockColumn(dir) {
    if (!activeInp) return;
    var fieldKey = activeInp.getAttribute('data-stock-field');
    var stockList = document.getElementById('view-stock');
    if (!fieldKey || !stockList) {
      closeKeypad(true, false);
      return;
    }
    var beforeInputs = Array.prototype.slice.call(stockList.querySelectorAll('input.st-inp-box[data-stock-field="' + fieldKey + '"]'));
    var oldIdx = beforeInputs.indexOf(activeInp);
    var targetPid = (oldIdx >= 0 && beforeInputs[oldIdx + dir]) ? beforeInputs[oldIdx + dir].getAttribute('data-stock-pid') : null;

    // Commit current input cleanly first (may re-render the list if a stock filter is active)
    try { activeInp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}

    var afterInputs = Array.prototype.slice.call(stockList.querySelectorAll('input.st-inp-box[data-stock-field="' + fieldKey + '"]'));
    var nextInp = null;
    if (targetPid) {
      nextInp = stockList.querySelector('input.st-inp-box[data-stock-pid="' + targetPid + '"][data-stock-field="' + fieldKey + '"]');
    }
    if (!nextInp && afterInputs.length > 0 && oldIdx >= 0) {
      var fallbackIdx = dir > 0 ? Math.min(oldIdx, afterInputs.length - 1) : Math.max(0, oldIdx - 1);
      if (afterInputs[fallbackIdx] && afterInputs[fallbackIdx] !== activeInp) {
        nextInp = afterInputs[fallbackIdx];
      }
    }
    if (nextInp) {
      bindInput(nextInp);
    } else {
      closeKeypad(false, false);
    }
  }

  function handleKey(code) {
    if (!activeInp || !document.body.contains(activeInp)) {
      closeKeypad(false, false);
      return;
    }
    var meta = getMeta(activeInp);

    if (code === 'NEXT') {
      if (meta.isStock) jumpStockColumn(1);
      else closeKeypad(true, false);
      return;
    }
    if (code === 'PREV') {
      if (meta.isStock) jumpStockColumn(-1);
      return;
    }

    if (code === 'CLR') {
      var cleared = (meta.stockField === 'tRet' || !meta.isStock) ? '' : '0';
      replaceFirst = true;
      applyBuffer(activeInp, cleared);
      return;
    }

    if (code === '+1') {
      if (meta.isPin) return;
      var parts = buf.trim() === '' ? ['0'] : buf.split('.');
      var ctn = parseInt(parts[0], 10);
      if (isNaN(ctn)) ctn = 0;
      var nextVal = (parts.length > 1 && parts[1] !== '') ? ((ctn + 1) + '.' + parts[1]) : String(ctn + 1);
      replaceFirst = false;
      applyBuffer(activeInp, nextVal);
      return;
    }

    if (code === 'BKSP') {
      replaceFirst = false;
      applyBuffer(activeInp, buf.length > 0 ? buf.slice(0, -1) : '');
      return;
    }

    if (code === '.') {
      if (meta.intOnly) return;
      if (replaceFirst || buf === '') {
        replaceFirst = false;
        applyBuffer(activeInp, '0.');
      } else if (buf.indexOf('.') === -1) {
        applyBuffer(activeInp, buf + '.');
      }
      return;
    }

    var maxLen = meta.maxLen || 11;
    if (replaceFirst || (buf === '0' && !meta.isPin)) {
      replaceFirst = false;
      applyBuffer(activeInp, code);
    } else if (buf.length < maxLen) {
      applyBuffer(activeInp, buf + code);
    }
  }

  // Distinguish deliberate tap from touch-scroll so scrolling over Stock inputs never pops up the keypad!
  var pendingTap = null;
  var lastScrollTs = 0;

  document.addEventListener('pointerdown', function(e) {
    var inp = e.target && e.target.closest ? e.target.closest('input') : null;
    if (!inp) {
      pendingTap = null;
      return;
    }
    if (inp === systemKbTarget) {
      pendingTap = null;
      return;
    }
    if (isNumericTarget(inp)) {
      // Suppress native OS keyboard without blocking native touch scrolling
      if (!inp.hasAttribute('data-orig-im')) {
        inp.setAttribute('data-orig-im', inp.getAttribute('inputmode') || 'decimal');
      }
      inp.setAttribute('inputmode', 'none');
      pendingTap = { inp: inp, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    } else {
      pendingTap = null;
      // Wait for focusin to close the custom numpad so the tapped text field does not shift out from under the finger
    }
  }, true);

  document.addEventListener('pointermove', function(e) {
    if (!pendingTap || e.pointerId !== pendingTap.id) return;
    if (Math.abs(e.clientX - pendingTap.x) > 8 || Math.abs(e.clientY - pendingTap.y) > 8) {
      pendingTap.moved = true;
      lastScrollTs = Date.now();
    }
  }, { capture: true, passive: true });

  document.addEventListener('pointercancel', function() {
    if (pendingTap) {
      pendingTap.moved = true;
      lastScrollTs = Date.now();
      pendingTap = null;
    }
  }, true);

  document.addEventListener('pointerup', function(e) {
    if (!pendingTap || e.pointerId !== pendingTap.id) return;
    var tap = pendingTap;
    pendingTap = null;
    if (tap.moved) return;
    var inp = e.target && e.target.closest ? e.target.closest('input') : null;
    if (inp === tap.inp && inp !== systemKbTarget && isNumericTarget(inp)) {
      try { inp.blur(); } catch (err) {}
      bindInput(inp);
    }
  }, true);

  function syncNativeKbPayLift() {
    var ae = document.activeElement;
    var inPayText = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && !isNumericTarget(ae) && ae.closest && ae.closest('#paySection'));
    if (!inPayText || sheet.classList.contains('open')) {
      document.body.classList.remove('kb-pay-lift');
      document.documentElement.style.setProperty('--kb-h', '0px');
      return;
    }
    var kbH = 0;
    if (window.visualViewport) {
      kbH = Math.max(0, Math.round(window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop));
    }
    document.documentElement.style.setProperty('--kb-h', kbH + 'px');
    document.body.classList.add('kb-pay-lift');
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncNativeKbPayLift);
    window.visualViewport.addEventListener('scroll', syncNativeKbPayLift);
  }

  // Fallback for keyboard Tab / programmatic focus (never fires during a touch scroll)
  document.addEventListener('focusin', function(e) {
    var inp = e.target && e.target.closest ? e.target.closest('input, textarea') : null;
    if (!inp || inp === systemKbTarget) return;
    if (isNumericTarget(inp)) {
      try { inp.blur(); } catch (err) {}
      if ((pendingTap && pendingTap.moved) || (Date.now() - lastScrollTs < 350)) return;
      bindInput(inp);
    } else {
      if (sheet.classList.contains('open')) {
        closeKeypad(true, false);
      }
      syncNativeKbPayLift();
    }
  });

  document.addEventListener('focusout', function() {
    setTimeout(syncNativeKbPayLift, 60);
  });

  // Prevent keypad buttons from stealing focus or bubbling
  sheet.addEventListener('pointerdown', function(e) {
    if (e.target && e.target.closest('button')) {
      e.preventDefault();
    }
  });

  document.getElementById('skpGrid').addEventListener('click', function(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-sk]') : null;
    if (!btn) return;
    handleKey(btn.getAttribute('data-sk'));
  });

  if (btnPrev) btnPrev.addEventListener('click', function() { handleKey('PREV'); });
  document.getElementById('skpBtnDone').addEventListener('click', function() { closeKeypad(true, false); });

  // One-tap switch to native phone keyboard if ever needed
  document.getElementById('skpBtnSysKb').addEventListener('click', function() {
    var target = activeInp;
    if (!target) return;
    systemKbTarget = target;
    closeKeypad(false, false);
    target.removeAttribute('readonly');
    target.setAttribute('inputmode', target.getAttribute('data-orig-im') || 'decimal');
    target.focus();
    try { target.select(); } catch (e) {}
    var onBlur = function() {
      if (systemKbTarget === target) systemKbTarget = null;
      target.removeEventListener('blur', onBlur);
    };
    target.addEventListener('blur', onBlur);
  });

  // Simultaneous Payment Drawer (Expand / Collapse / Split Cash & Bank) + Numpad coordination
  window._muhexOnPayDrawerToggle = function(isExpanded) {
    if (!sheet.classList.contains('open')) return;
    var sheetH = sheet.offsetHeight || 272;
    document.documentElement.style.setProperty('--skp-h', sheetH + 'px');
    if (isExpanded) {
      document.body.classList.add('skp-pay-lift');
      var payInp = document.getElementById('payAmountInput');
      if (payInp && activeInp !== payInp) {
        bindInput(payInp);
      }
    } else {
      document.body.classList.remove('skp-pay-lift');
      if (activeInp && activeInp.closest && activeInp.closest('#paySection')) {
        closeKeypad(false, false);
      }
    }
  };

  window._muhexSyncKeypadInput = function(inp) {
    if (!sheet.classList.contains('open') || !inp || activeInp !== inp) return;
    buf = String(inp.value || '');
    replaceFirst = true;
    updateHeaderDisplay();
  };

  window._muhexIsKeypadOpen = function() {
    return sheet.classList.contains('open');
  };

  window._muhexCloseKeypad = function(commit) {
    if (sheet.classList.contains('open')) closeKeypad(!!commit, false);
  };

  // Auto-close keypad on bottom nav tab switches
  document.addEventListener('click', function(e) {
    var navBtn = e.target && e.target.closest ? e.target.closest('#bottomNav .nav-btn, #btnCenterAction') : null;
    if (navBtn && sheet.classList.contains('open')) closeKeypad(true, false);
  });
})();
