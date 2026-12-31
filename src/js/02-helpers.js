  /* ==========================================================================
     2. NUMERIC, CURRENCY & INPUT VALIDATION HELPERS
     ========================================================================== */
  var _lastGeneratedUid = 0;
  function generateUid() {
    var now = Date.now();
    State.idSeq = (State.idSeq + 1) % 1000;
    var candidate = now * 1000 + State.idSeq;
    if (candidate <= _lastGeneratedUid) candidate = _lastGeneratedUid + 1;
    _lastGeneratedUid = candidate;
    return candidate;
  }

  // Cents-based integer rounding to prevent IEEE-754 floating-point drift
  function round2(n) {
    var v = Number(n);
    if (isNaN(v) || !isFinite(v)) return 0;
    return Math.round((v + Number.EPSILON) * 100) / 100;
  }

  function round4(n) {
    var v = Number(n);
    if (isNaN(v) || !isFinite(v)) return 0;
    return Math.round((v + Number.EPSILON) * 10000) / 10000;
  }

  function sanitizePositiveNumber(val, maxDecimals) {
    var num = parseFloat(val);
    if (isNaN(num) || !isFinite(num) || num < 0) return 0;
    return maxDecimals === 2 ? round2(num) : round4(num);
  }

  function enforceSingleDecimalInput(inputEl, allowNegative) {
    if (!inputEl) return;
    inputEl.addEventListener("keydown", function(e) {
      if (e.key === "e" || e.key === "E" || e.key === "+") {
        e.preventDefault();
      }
      if (!allowNegative && e.key === "-") {
        e.preventDefault();
      }
      if (e.key === "." && String(this.value).indexOf(".") !== -1) {
        e.preventDefault();
      }
    });
    inputEl.addEventListener("input", function() {
      var raw = String(this.value);
      var cleaned = raw.replace(/[^0-9.-]/g, "");
      if (!allowNegative) cleaned = cleaned.replace(/-/g, "");
      var parts = cleaned.split(".");
      if (parts.length > 2) {
        cleaned = parts[0] + "." + parts.slice(1).join("");
      }
      if (cleaned !== raw) this.value = cleaned;
    });
  }

  function toRealDate(tsOrId) {
    var num = Number(tsOrId);
    if (num > 1e14) num = Math.floor(num / 1000);
    return (tsOrId instanceof Date) ? tsOrId : new Date(num);
  }

  function toDateKey(ts) {
    var d = toRealDate(ts);
    if (isNaN(d.getTime())) return "unknown";
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function formatShortDate(tsOrDate, includeTime) {
    var d = toRealDate(tsOrDate);
    if (isNaN(d.getTime())) return String(tsOrDate || "");
    var base = d.getDate() + " " + MONTHS_SHORT[d.getMonth()] + " " + String(d.getFullYear()).slice(-2);
    if (!includeTime) return base;
    return base + ", " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function formatDateKeyLabel(dk) {
    var parts = String(dk || "").split("-");
    if (parts.length !== 3) return dk;
    var y = parts[0].slice(-2);
    var m = parseInt(parts[1], 10) - 1;
    var d = parseInt(parts[2], 10);
    return d + " " + (MONTHS_SHORT[m] || "") + " " + y;
  }

  function fmt(num) {
    return round2(num).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmt0(num) {
    return round4(num).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function escHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var UI_ICONS = {
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
    x: '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>',
    check: '<polyline points="20 6 9 17 4 12"></polyline>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>',
    undo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><polyline points="3 3 3 8 8 8"></polyline>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>',
    chevDown: '<polyline points="6 9 12 15 18 9"></polyline>',
    chevUp: '<polyline points="18 15 12 9 6 15"></polyline>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline>',
    arrowUp: '<line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline>',
    arrowDown: '<line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline>',
    pin: '<path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1z"></path>',
    edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"></path>',
    backspace: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path><line x1="18" y1="9" x2="12" y2="15"></line><line x1="12" y1="9" x2="18" y2="15"></line>',
    keyboard: '<rect x="2" y="4" width="20" height="16" rx="2"></rect><line x1="6" y1="8" x2="6.01" y2="8"></line><line x1="10" y1="8" x2="10.01" y2="8"></line><line x1="14" y1="8" x2="14.01" y2="8"></line><line x1="18" y1="8" x2="18.01" y2="8"></line><line x1="6" y1="12" x2="6.01" y2="12"></line><line x1="10" y1="12" x2="10.01" y2="12"></line><line x1="14" y1="12" x2="14.01" y2="12"></line><line x1="18" y1="12" x2="18.01" y2="12"></line><line x1="7" y1="16" x2="17" y2="16"></line>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>',
    list: '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect>',
    swap: '<polyline points="17 2 21 6 17 10"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 22 3 18 7 14"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path>',
    grip: '<circle cx="9" cy="6" r="1"></circle><circle cx="15" cy="6" r="1"></circle><circle cx="9" cy="12" r="1"></circle><circle cx="15" cy="12" r="1"></circle><circle cx="9" cy="18" r="1"></circle><circle cx="15" cy="18" r="1"></circle>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>',
    share: '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>',
    clock: '<circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
    note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>'
  };
  function uiIcon(name, cls) {
    var body = UI_ICONS[name] || "";
    return '<svg class="ui-ico' + (cls ? (" " + cls) : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
  }
  var PHONE_CALL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true">' + UI_ICONS.phone + '</svg>';

  function extractPhoneFromShop(shopName) {
    var str = String(shopName || "");
    var re = /(?:\+)?\d(?:(?:[\s\-]|\s*\(\s*|\s*\)\s*)?\d){6,14}/g;
    var m;
    while ((m = re.exec(str)) !== null) {
      var raw = m[0].trim();
      var start = m.index;
      var before = str.slice(Math.max(0, start - 10), start);
      if (/(?:\b(?:tin|inv|id|ref|acc|acct|vat|no)\s*[:#\-]?\s*|#)$/i.test(before)) continue;
      if (start > 0 && /[a-zA-Z0-9]/.test(str.charAt(start - 1))) continue;
      var hasPlus = raw.charAt(0) === "+";
      var digits = raw.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) continue;
      return (hasPlus ? "+" : "") + digits;
    }
    return null;
  }

  function formatCategoryLabel(raw) {
    var clean = String(raw || "").trim().replace(/\s+/g, " ");
    if (!clean) return "";
    return clean.split(" ").map(function(w) {
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join(" ");
  }

