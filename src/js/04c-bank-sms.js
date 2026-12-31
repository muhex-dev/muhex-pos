  /* ==========================================================================
     4C. BANK SMS PARSER — DEPOSITS / CREDITS & DEBITS
     Zero-dependency parser tuned for Ethiopian banks & mobile money:
     Telebirr, CBE, CBE Birr, Awash, BOA, Dashen/Amole, Coop, Wegagen,
     Hibret, Zemen, NIB, Abay, Enat & M-Pesa.
     ========================================================================== */
  var BANK_SMS_PROVIDERS = [
    { name: "Telebirr", re: /\btelebirr\b/i },
    { name: "CBE Birr", re: /\bcbe[\s-]*birr\b/i },
    { name: "CBE", re: /\b(?:commercial bank of ethiopia|\bcbe\b|ft[0-9a-z]{8,})/i },
    { name: "Awash", re: /\bawash\b/i },
    { name: "BOA", re: /\b(?:bank of abyssinia|\bboa\b|abyssinia)\b/i },
    { name: "Dashen", re: /\b(?:dashen|amole)\b/i },
    { name: "Coop", re: /\b(?:coop(?:erative)?\s*bank|ebirr|coopay)\b/i },
    { name: "Wegagen", re: /\bwegagen\b/i },
    { name: "Hibret", re: /\b(?:hibret|united bank)\b/i },
    { name: "Zemen", re: /\bzemen\b/i },
    { name: "NIB", re: /\b(?:nib\s*international|\bnib\b)\b/i },
    { name: "Abay", re: /\babay\b/i },
    { name: "Enat", re: /\benat\b/i },
    { name: "M-Pesa", re: /\bm-?pesa\b/i }
  ];

  function detectSmsBank(text) {
    var s = String(text || "");
    for (var i = 0; i < BANK_SMS_PROVIDERS.length; i++) {
      if (BANK_SMS_PROVIDERS[i].re.test(s)) return BANK_SMS_PROVIDERS[i].name;
    }
    return "Bank";
  }

  function detectSmsDirection(text) {
    var s = String(text || "").toLowerCase();
    // Strong explicit debit phrases
    var isDebit = /\b(has been debited|account.{0,20}debited|debited with|debited by|you have transferred|transferred .{0,25} to |you have sent|sent .{0,25} to |you paid|have paid|paid etb|payment of.{0,25}to|withdrawn|cash withdrawal|recharged|airtime|service charge|debited from)\b/.test(s);
    // Strong explicit credit/deposit phrases
    var isCredit = /\b(has been credited|account.{0,20}credited|credited with|credited by|you have received|have received|received etb|deposited|deposit of|incoming transfer|transferred .{0,25} from |paid you|sent you|cash in)\b/.test(s);
    if (isCredit && !isDebit) return "credit";
    if (isDebit && !isCredit) return "debit";
    // Tie-break by whichever verb appears earliest in the sentence (ignoring balance notice)
    var main = s.split(/\b(?:your\s+)?(?:current|available|new|total)\s+balance\b/)[0] || s;
    var cIdx = main.search(/\b(credited|received|deposit(?:ed)?)\b/);
    var dIdx = main.search(/\b(debited|transferred|withdrawn|sent|paid)\b/);
    if (cIdx !== -1 && (dIdx === -1 || cIdx < dIdx)) return "credit";
    if (dIdx !== -1) return "debit";
    return "credit";
  }

  function parseSmsAmount(text) {
    var s = String(text || "");
    // Strip balance tail so we NEVER grab the remaining account balance instead of the transaction amount
    var core = s.replace(/\b(?:your\s+)?(?:current|available|new|updated|remaining|total|closing)?\s*balance(?:\s+is)?[\s:=]*(?:etb|birr|br\.?)?\s*[\d,]+(?:\.\d{1,2})?/gi, " ");
    core = core.replace(/\b(?:service\s*charge|commission|vat|fee|charge)\s*(?:of|is|:)?\s*(?:etb|birr|br\.?)?\s*[\d,]+(?:\.\d{1,2})?/gi, " ");

    // Priority 1: currency-tagged amount right after credit/debit/received/transferred/paid verbs
    var mVerb = core.match(/\b(?:credited(?:\s+with|\s+by)?|debited(?:\s+with|\s+by)?|received|transferred|deposited|deposit\s+of|sent|paid|withdrawn)\s+(?:the\s+sum\s+of\s+)?(?:etb|birr|br\.?)?\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (mVerb) {
      var v1 = parseFloat(mVerb[1].replace(/,/g, ""));
      if (isFinite(v1) && v1 > 0) return round2(v1);
    }

    // Priority 2: explicit ETB / Birr amount in the remaining core text
    var mCurr = core.match(/\b(?:etb|birr|br\.?)\s*([\d,]+(?:\.\d{1,2})?)/i)
      || core.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:etb|birr|br\.?)\b/i);
    if (mCurr) {
      var v2 = parseFloat(mCurr[1].replace(/,/g, ""));
      if (isFinite(v2) && v2 > 0) return round2(v2);
    }

    return 0;
  }

  function parseSmsRef(text) {
    var s = String(text || "");
    // CBE FT reference
    var mFt = s.match(/\b(FT[0-9A-Z]{6,16})\b/i);
    if (mFt) return mFt[1].toUpperCase();
    // Telebirr / explicit transaction / ref ID
    var mTx = s.match(/\b(?:transaction\s*(?:number|no\.?|id)|txn\s*(?:id|no\.?)|ref(?:erence)?\s*(?:no\.?|number|id)?|receipt\s*(?:no\.?|id)?)(?:\s+is)?[\s.:#-]*([A-Z0-9]{6,20})\b/i);
    if (mTx && /\d/.test(mTx[1])) return mTx[1].toUpperCase();
    return "";
  }

  function parseSmsDateKey(text, fallbackDateKey) {
    var s = String(text || "");
    // ISO: 2026-12-31
    var mIso = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
    if (mIso) {
      var yi = parseInt(mIso[1], 10), mi = parseInt(mIso[2], 10), di = parseInt(mIso[3], 10);
      if (yi >= 2020 && yi <= 2040 && mi >= 1 && mi <= 12 && di >= 1 && di <= 31) {
        return yi + "-" + String(mi).padStart(2, "0") + "-" + String(di).padStart(2, "0");
      }
    }
    // Day/Month/Year: 31/12/2026 or 31-12-2026
    var mDmy = s.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b/);
    if (mDmy) {
      var dd = parseInt(mDmy[1], 10), mm = parseInt(mDmy[2], 10), yy = parseInt(mDmy[3], 10);
      if (yy >= 2020 && yy <= 2040 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return yy + "-" + String(mm).padStart(2, "0") + "-" + String(dd).padStart(2, "0");
      }
    }
    // Named month: Dec 31, 2026 or 31 Dec 2026
    var mMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    var mNamed = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/i);
    if (mNamed) {
      return mNamed[3] + "-" + String(mMap[mNamed[1].toLowerCase().slice(0, 3)]).padStart(2, "0") + "-" + String(parseInt(mNamed[2], 10)).padStart(2, "0");
    }
    var mNamed2 = s.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?\s+(\d{4})\b/i);
    if (mNamed2) {
      return mNamed2[3] + "-" + String(mMap[mNamed2[2].toLowerCase().slice(0, 3)]).padStart(2, "0") + "-" + String(parseInt(mNamed2[1], 10)).padStart(2, "0");
    }
    if (fallbackDateKey && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateKey)) return fallbackDateKey;
    return toDateKey(Date.now());
  }

  function parseSmsTime(text) {
    var m = String(text || "").match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?\b/i);
    if (!m) return "";
    var hh = parseInt(m[1], 10), mm = m[2], ap = m[3] ? m[3].toUpperCase() : "";
    if (hh > 23 || parseInt(mm, 10) > 59) return "";
    return String(hh).padStart(2, "0") + ":" + mm + (ap ? (" " + ap) : "");
  }

  function parseSmsParty(text, dir) {
    var s = String(text || "").replace(/\s+/g, " ").trim();
    var m;
    if (dir === "credit") {
      m = s.match(/\bfrom\s+([A-Za-z][A-Za-z\s.'-]{2,40}?)(?=\s*(?:\(|on\s+\d|at\s+\d|your\b|via\b|with\b|transaction\b|ref\b|date\b|\.|,|;|$))/i);
    } else {
      m = s.match(/\bto\s+([A-Za-z][A-Za-z\s.'-]{2,40}?)(?=\s*(?:\(|on\s+\d|at\s+\d|your\b|via\b|with\b|transaction\b|ref\b|date\b|\.|,|;|$))/i);
    }
    if (m) {
      var name = m[1].trim().replace(/\s+/g, " ");
      if (!/^(your|the|account|our|etb|birr)$/i.test(name)) return name;
    }
    return "";
  }

  function computeSmsDedupeKey(entry) {
    var bank = String(entry.bank || "Bank").toLowerCase().replace(/\s+/g, "");
    var ref = String(entry.ref || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (ref.length >= 6) return "ref:" + bank + ":" + ref;
    var snippet = String(entry.raw || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 64);
    var amt = Math.round((Number(entry.amount) || 0) * 100);
    return "sig:" + bank + ":" + (entry.dir === "debit" ? "d" : "c") + ":" + amt + ":" + (entry.dateKey || "") + ":" + snippet;
  }

  function splitBulkSmsText(rawText) {
    var normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!normalized) return [];
    // Primary split: blank lines or separator dashes
    var blocks = normalized.split(/\n\s*(?:---+|\*\*\*+)\s*\n|\n{2,}/);
    var out = [];
    blocks.forEach(function(blk) {
      var t = blk.trim();
      if (!t) return;
      // Secondary split: consecutive lines that each start like a standalone bank SMS
      var subLines = t.split(/\n(?=(?:Dear\s+\w|You\s+have\s+(?:received|transferred|paid|sent)|Your\s+(?:account|CBE|Awash|BOA)|From:\s|Telebirr|CBE\s|AWASH))/i);
      subLines.forEach(function(sl) {
        var clean = sl.trim();
        if (clean.length >= 10) out.push(clean);
      });
    });
    return out;
  }

  function parseSingleBankSms(text, fallbackDateKey) {
    var raw = String(text || "").replace(/\s+/g, " ").trim();
    if (raw.length < 10) return null;
    var amount = parseSmsAmount(raw);
    if (amount <= 0) return null;
    var bank = detectSmsBank(raw);
    var dir = detectSmsDirection(raw);
    var ref = parseSmsRef(raw);
    var dateKey = parseSmsDateKey(raw, fallbackDateKey);
    var time = parseSmsTime(raw);
    var party = parseSmsParty(raw, dir);
    var entry = {
      bank: bank,
      dir: dir,
      amount: amount,
      ref: ref,
      party: party,
      dateKey: dateKey,
      time: time,
      raw: raw.slice(0, 320)
    };
    entry.dedupeKey = computeSmsDedupeKey(entry);
    return entry;
  }

  function parseBankSmsBatch(rawText, fallbackDateKey) {
    var chunks = splitBulkSmsText(rawText);
    var existing = {};
    (State.bankSms || []).forEach(function(item) {
      if (item && item.dedupeKey) existing[item.dedupeKey] = true;
    });
    var seenInBatch = {};
    var results = [];
    chunks.forEach(function(ch) {
      var parsed = parseSingleBankSms(ch, fallbackDateKey);
      if (!parsed) return;
      var isDup = !!(existing[parsed.dedupeKey] || seenInBatch[parsed.dedupeKey]);
      seenInBatch[parsed.dedupeKey] = true;
      parsed.duplicate = isDup;
      results.push(parsed);
    });
    return results;
  }

  function sanitizeBankSms(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = {};
    var out = [];
    arr.forEach(function(item) {
      if (!item || typeof item !== "object") return;
      var amt = sanitizePositiveNumber(item.amount, 2);
      if (amt <= 0) return;
      var dateKey = (item.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(String(item.dateKey))) ? String(item.dateKey) : toDateKey(Date.now());
      var clean = {
        id: Number(item.id) || generateUid(),
        bank: String(item.bank || "Bank").trim().slice(0, 24) || "Bank",
        dir: item.dir === "debit" ? "debit" : "credit",
        amount: amt,
        ref: String(item.ref || "").trim().slice(0, 28),
        party: String(item.party || "").trim().slice(0, 60),
        dateKey: dateKey,
        time: String(item.time || "").trim().slice(0, 12),
        raw: String(item.raw || "").trim().slice(0, 320),
        note: String(item.note || "").trim().slice(0, 160),
        starred: !!item.starred,
        ts: Number(item.ts) || Date.now()
      };
      clean.dedupeKey = String(item.dedupeKey || computeSmsDedupeKey(clean));
      if (seen[clean.dedupeKey]) {
        // Keep note/starred if merging a duplicate record that carries user annotations
        var prev = seen[clean.dedupeKey];
        if (!prev.note && clean.note) prev.note = clean.note;
        if (!prev.starred && clean.starred) prev.starred = true;
        return;
      }
      seen[clean.dedupeKey] = clean;
      out.push(clean);
    });
    out.sort(function(a, b) {
      if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
      return (b.ts || 0) - (a.ts || 0);
    });
    return out;
  }

  function computeBankSmsMetrics(activeDate, periodMode) {
    var mode = periodMode || "day";
    var anchorKey = (activeDate && /^\d{4}-\d{2}-\d{2}$/.test(activeDate)) ? activeDate : toDateKey(Date.now());
    var anchorParts = anchorKey.split("-").map(function(n) { return parseInt(n, 10); });
    var anchorMs = new Date(anchorParts[0], anchorParts[1] - 1, anchorParts[2]).getTime();
    var weekStartKey = toDateKey(anchorMs - 6 * 86400000);
    var monthPrefix = anchorKey.slice(0, 7);

    var periodLabel = "All Time";
    if (mode === "day") {
      periodLabel = (activeDate === "all") ? "Today" : formatDateKeyLabel(anchorKey);
    } else if (mode === "week") {
      periodLabel = "Last 7 Days";
    } else if (mode === "month") {
      periodLabel = MONTHS_SHORT[Math.max(0, anchorParts[1] - 1)] + " " + anchorParts[0];
    }

    var allSms = State.bankSms || [];
    var starredList = allSms.filter(function(item) { return !!(item && item.starred); });

    var list = allSms.filter(function(item) {
      var dk = item && item.dateKey ? item.dateKey : "";
      if (mode === "all") return true;
      if (mode === "day") return dk === anchorKey;
      if (mode === "week") return dk >= weekStartKey && dk <= anchorKey;
      if (mode === "month") return dk.slice(0, 7) === monthPrefix;
      return true;
    });

    var creditCents = 0, debitCents = 0, creditCount = 0, debitCount = 0, starredInPeriod = 0;
    var byBank = {};
    list.forEach(function(item) {
      var cents = Math.round((Number(item.amount) || 0) * 100);
      var bk = item.bank || "Bank";
      if (!byBank[bk]) {
        byBank[bk] = { creditCents: 0, debitCents: 0, creditCount: 0, debitCount: 0, count: 0 };
      }
      if (item.dir === "debit") {
        debitCents += cents;
        debitCount++;
        byBank[bk].debitCents += cents;
        byBank[bk].debitCount++;
      } else {
        creditCents += cents;
        creditCount++;
        byBank[bk].creditCents += cents;
        byBank[bk].creditCount++;
      }
      if (item.starred) starredInPeriod++;
      byBank[bk].count++;
    });

    var bankList = Object.keys(byBank).map(function(bk) {
      var b = byBank[bk];
      return {
        bank: bk,
        creditTotal: round2(b.creditCents / 100),
        debitTotal: round2(b.debitCents / 100),
        netTotal: round2((b.creditCents - b.debitCents) / 100),
        creditCount: b.creditCount,
        debitCount: b.debitCount,
        count: b.count
      };
    }).sort(function(a, b) {
      return (b.creditTotal + b.debitTotal) - (a.creditTotal + a.debitTotal);
    });

    return {
      mode: mode,
      periodLabel: periodLabel,
      list: list,
      totalCount: list.length,
      creditTotal: round2(creditCents / 100),
      debitTotal: round2(debitCents / 100),
      netTotal: round2((creditCents - debitCents) / 100),
      creditCount: creditCount,
      debitCount: debitCount,
      starredList: starredList,
      starredCount: starredList.length,
      starredInPeriod: starredInPeriod,
      byBank: byBank,
      bankList: bankList
    };
  }
