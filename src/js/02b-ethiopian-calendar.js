  /* ==========================================================================
     2B. ETHIOPIAN <-> GREGORIAN CALENDAR HELPERS (EXACT JDN MATH)
     Beyene-Kudlek / ICU4J epoch (ERA = 1723856), zero dependencies, timezone-safe
     ========================================================================== */
  var ET_ERA = 1723856;
  var ET_MONTHS = [
    "Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit",
    "Megabit", "Miazia", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"
  ];
  var ET_MONTHS_SHORT = [
    "Mes", "Tik", "Hid", "Tah", "Tir", "Yek",
    "Meg", "Mia", "Gin", "Sen", "Ham", "Neh", "Pag"
  ];
  var GC_MONTHS_LONG = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  var WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function gregorianToJdn(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var y1 = y + 4800 - a;
    var m1 = m + 12 * a - 3;
    return d + Math.floor((153 * m1 + 2) / 5) + 365 * y1
      + Math.floor(y1 / 4) - Math.floor(y1 / 100) + Math.floor(y1 / 400) - 32045;
  }

  function jdnToGregorian(jdn) {
    var a = jdn + 32044;
    var b = Math.floor((4 * a + 3) / 146097);
    var c = a - Math.floor((146097 * b) / 4);
    var d = Math.floor((4 * c + 3) / 1461);
    var e = c - Math.floor((1461 * d) / 4);
    var m = Math.floor((5 * e + 2) / 153);
    return {
      year: 100 * b + d - 4800 + Math.floor(m / 10),
      month: m + 3 - 12 * Math.floor(m / 10),
      day: e - Math.floor((153 * m + 2) / 5) + 1
    };
  }

  function jdnToEthiopian(jdn) {
    var offset = jdn - ET_ERA;
    var r = ((offset % 1461) + 1461) % 1461;
    var n = (r % 365) + 365 * Math.floor(r / 1460);
    return {
      year: 4 * Math.floor(offset / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
      month: Math.floor(n / 30) + 1,
      day: (n % 30) + 1
    };
  }

  function ethiopianToJdn(y, m, d) {
    return ET_ERA + 365 + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d - 1;
  }

  function parseDateKeyParts(dk) {
    var m = String(dk || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return { year: parseInt(m[1], 10), month: parseInt(m[2], 10), day: parseInt(m[3], 10) };
  }

  function partsToDateKey(y, m, d) {
    return String(y).padStart(4, "0") + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  function isEthiopianLeapYear(etYear) {
    return ((etYear % 4) + 4) % 4 === 3;
  }

  function getEthiopianMonthDays(etYear, etMonth) {
    if (etMonth < 13) return 30;
    return isEthiopianLeapYear(etYear) ? 6 : 5;
  }

  function getGregorianMonthDays(gy, gm) {
    return new Date(gy, gm, 0).getDate();
  }

  function dateKeyToEthiopian(dk) {
    var p = parseDateKeyParts(dk);
    if (!p) return null;
    var et = jdnToEthiopian(gregorianToJdn(p.year, p.month, p.day));
    return {
      year: et.year,
      month: et.month,
      day: et.day,
      monthName: ET_MONTHS[et.month - 1] || "",
      monthShort: ET_MONTHS_SHORT[et.month - 1] || "",
      isLeap: isEthiopianLeapYear(et.year)
    };
  }

  function ethiopianToDateKey(etYear, etMonth, etDay) {
    var g = jdnToGregorian(ethiopianToJdn(etYear, etMonth, etDay));
    return partsToDateKey(g.year, g.month, g.day);
  }

  function addDaysToDateKey(dk, deltaDays) {
    var p = parseDateKeyParts(dk);
    if (!p) return toDateKey(Date.now());
    var g = jdnToGregorian(gregorianToJdn(p.year, p.month, p.day) + deltaDays);
    return partsToDateKey(g.year, g.month, g.day);
  }

  function getDateKeyWeekday(dk) {
    var p = parseDateKeyParts(dk);
    if (!p) return 0;
    // JDN 0 = Monday; (jdn + 1) % 7 yields 0=Sun..6=Sat
    return (gregorianToJdn(p.year, p.month, p.day) + 1) % 7;
  }

  function formatEthiopianLabel(dk, includeYear) {
    var et = dateKeyToEthiopian(dk);
    if (!et) return String(dk || "");
    return et.monthName + " " + et.day + (includeYear ? (", " + et.year + " EC") : "");
  }

  function formatEthiopianShort(dk) {
    var et = dateKeyToEthiopian(dk);
    if (!et) return String(dk || "");
    return et.day + " " + et.monthShort + " " + String(et.year).slice(-2);
  }

  function getCalendarMode() {
    return (State.settings && State.settings.calendarMode === "ec") ? "ec" : "gc";
  }

