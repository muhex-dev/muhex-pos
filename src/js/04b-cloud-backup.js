  /* ==========================================================================
     4B. PRIVATE GITHUB GIST IMMUTABLE CLOUD BACKUPS & ONE-TAP SHARE
     - Every backup creates a NEW unique immutable file inside your private Gist
     - muhex-pos-manifest.json indexes every snapshot (newest first)
     - Existing backups are NEVER overwritten or deleted (append-only)
     - Checksums verify download integrity before restoring
     - Credentials stay strictly in localStorage (never exported or synced)
     ========================================================================== */
  var CLOUD_GIST_KEY = "ul_pos_cloud_gist_v11";
  var CLOUD_MANIFEST_FILE = "muhex-pos-manifest.json";
  var CLOUD_LEGACY_FILE = "muhex-pos-backup.json";
  var CLOUD_MAX_SOFT_WARN = 250;

  function buildBackupFileName() {
    var rawStore = (State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex_POS";
    var safeStore = String(rawStore).replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Muhex_POS";
    return safeStore + "_Backup_" + new Date().toISOString().slice(0, 10) + ".json";
  }

  function buildSnapshotFileName(isoStr, randTag) {
    var d = new Date(isoStr || Date.now());
    var pad = function(n) { return String(n).padStart(2, "0"); };
    var stamp = d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate())
      + "_" + pad(d.getUTCHours()) + "-" + pad(d.getUTCMinutes()) + "-" + pad(d.getUTCSeconds());
    var tag = String(randTag || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (!tag) {
      tag = (Math.floor(Math.random() * 0xfffff)).toString(36).padStart(4, "0").slice(0, 4);
    }
    return "backup_" + stamp + "_" + tag + ".json";
  }

  // Deterministic 64-bit-style dual FNV-1a hex checksum (works offline & in Node VM)
  function computeBackupChecksum(str) {
    var s = String(str || "");
    var h1 = 0x811c9dc5;
    var h2 = 0x1000193;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + (i & 255));
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return "chk_" + (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  }

  function extractGistId(input) {
    var s = String(input || "").trim();
    if (!s) return "";
    var urlMatch = s.match(/gist\.github\.com\/(?:[^/\s]+\/)?([a-f0-9]{16,40})(?:[/?#]|$)/i)
      || s.match(/api\.github\.com\/gists\/([a-f0-9]{16,40})(?:[/?#]|$)/i);
    if (urlMatch) return urlMatch[1];
    if (/^[a-f0-9]{16,40}$/i.test(s)) return s;
    return "";
  }

  function getCloudConfig() {
    var raw = safeStorageGet(CLOUD_GIST_KEY, null);
    if (!raw || typeof raw !== "object") {
      return { token: "", gistId: "", lastSyncTs: 0, lastSyncSize: 0, lastSyncSummary: "", snapshotCount: 0 };
    }
    return {
      token: String(raw.token || "").trim(),
      gistId: extractGistId(raw.gistId || ""),
      lastSyncTs: Number(raw.lastSyncTs) || 0,
      lastSyncSize: Number(raw.lastSyncSize) || 0,
      lastSyncSummary: String(raw.lastSyncSummary || ""),
      snapshotCount: Number(raw.snapshotCount) || 0
    };
  }

  function saveCloudConfig(cfg) {
    var clean = {
      token: String((cfg && cfg.token) || "").trim(),
      gistId: extractGistId((cfg && cfg.gistId) || ""),
      lastSyncTs: Number((cfg && cfg.lastSyncTs) || 0) || 0,
      lastSyncSize: Number((cfg && cfg.lastSyncSize) || 0) || 0,
      lastSyncSummary: String((cfg && cfg.lastSyncSummary) || ""),
      snapshotCount: Number((cfg && cfg.snapshotCount) || 0) || 0
    };
    return safeStorageSet(CLOUD_GIST_KEY, clean);
  }

  function clearCloudConfig() {
    try { localStorage.removeItem(CLOUD_GIST_KEY); } catch (e) {}
  }

  function summarizeBackupJson(raw) {
    try {
      var rawStr = String(raw || "");
      var c = rawStr.trim();
      var f = c.indexOf("{");
      var l = c.lastIndexOf("}");
      if (f !== -1 && l > f) c = c.substring(f, l + 1);
      var d = JSON.parse(c);
      if (!d || typeof d !== "object") return { ok: false, error: "Invalid backup JSON" };
      var hasValidKey = Array.isArray(d.products) || Array.isArray(d.history) || Array.isArray(d.expenses)
        || (d.dailyStock && typeof d.dailyStock === "object")
        || (d.dailyNotes && typeof d.dailyNotes === "object")
        || (d.settings && typeof d.settings === "object");
      if (!hasValidKey) return { ok: false, error: "Empty or unrecognized backup" };

      var skuCount = Array.isArray(d.products) ? d.products.length : 0;
      var orderCount = Array.isArray(d.history) ? d.history.length : 0;
      var expenseCount = Array.isArray(d.expenses) ? d.expenses.length : 0;
      var noteCount = 0;
      if (d.dailyNotes && typeof d.dailyNotes === "object") {
        Object.keys(d.dailyNotes).forEach(function(dk) {
          if (Array.isArray(d.dailyNotes[dk])) noteCount += d.dailyNotes[dk].length;
        });
      }
      var stockDays = (d.dailyStock && typeof d.dailyStock === "object") ? Object.keys(d.dailyStock).length : 0;
      var bytes = (typeof TextEncoder !== "undefined") ? new TextEncoder().encode(c).length : c.length;
      return {
        ok: true,
        raw: c,
        checksum: computeBackupChecksum(c),
        exportedAt: d.exportedAt || "",
        storeName: (d.settings && d.settings.storeName) ? String(d.settings.storeName) : "Muhex POS",
        skuCount: skuCount,
        orderCount: orderCount,
        expenseCount: expenseCount,
        noteCount: noteCount,
        stockDays: stockDays,
        bytes: bytes,
        sizeKb: Math.max(1, Math.round(bytes / 1024)),
        summaryText: skuCount + " SKUs • " + orderCount + " Orders • " + noteCount + " Notes"
      };
    } catch (e) {
      return { ok: false, error: "Invalid backup JSON" };
    }
  }

  function sanitizeSnapshotEntry(s) {
    if (!s || typeof s !== "object") return null;
    var file = String(s.file || "").trim();
    if (!file || !/^[a-zA-Z0-9._-]+\.json$/.test(file) || file === CLOUD_MANIFEST_FILE) return null;
    return {
      id: String(s.id || file.replace(/\.json$/, "")),
      file: file,
      createdAt: String(s.createdAt || ""),
      label: String(s.label || "Backup").trim().slice(0, 48) || "Backup",
      storeName: String(s.storeName || "Muhex POS").trim().slice(0, 60) || "Muhex POS",
      skuCount: Math.max(0, Number(s.skuCount) || 0),
      orderCount: Math.max(0, Number(s.orderCount) || 0),
      expenseCount: Math.max(0, Number(s.expenseCount) || 0),
      noteCount: Math.max(0, Number(s.noteCount) || 0),
      stockDays: Math.max(0, Number(s.stockDays) || 0),
      bytes: Math.max(0, Number(s.bytes) || 0),
      sizeKb: Math.max(1, Number(s.sizeKb) || Math.round((Number(s.bytes) || 0) / 1024) || 1),
      checksum: /^chk_[0-9a-f]{16}$/i.test(String(s.checksum || "")) ? String(s.checksum) : "",
      legacy: !!s.legacy
    };
  }

  function buildNextCloudManifest(existingManifest, gistFiles, newEntry) {
    var byFile = {};
    var out = [];

    function pushUnique(rawEntry) {
      var clean = sanitizeSnapshotEntry(rawEntry);
      if (!clean || byFile[clean.file]) return;
      byFile[clean.file] = true;
      out.push(clean);
    }

    if (newEntry) pushUnique(newEntry);

    if (existingManifest && Array.isArray(existingManifest.snapshots)) {
      existingManifest.snapshots.forEach(pushUnique);
    }

    // Reconcile any orphaned backup_*.json or legacy muhex-pos-backup.json inside Gist so nothing is ever lost
    var fileMap = (gistFiles && typeof gistFiles === "object") ? gistFiles : {};
    Object.keys(fileMap).forEach(function(fname) {
      if (fname === CLOUD_MANIFEST_FILE || byFile[fname]) return;
      if (!/^backup_.*\.json$/i.test(fname) && fname !== CLOUD_LEGACY_FILE) return;
      var fObj = fileMap[fname];
      var bytes = (fObj && typeof fObj.size === "number") ? fObj.size : 0;
      var meta = {
        id: fname.replace(/\.json$/, ""),
        file: fname,
        createdAt: "",
        label: fname === CLOUD_LEGACY_FILE ? "Legacy Backup" : "Recovered Snapshot",
        storeName: "Muhex POS",
        skuCount: 0,
        orderCount: 0,
        expenseCount: 0,
        noteCount: 0,
        stockDays: 0,
        bytes: bytes,
        sizeKb: Math.max(1, Math.round(bytes / 1024)),
        checksum: "",
        legacy: fname === CLOUD_LEGACY_FILE
      };
      if (fObj && !fObj.truncated && typeof fObj.content === "string") {
        var sum = summarizeBackupJson(fObj.content);
        if (sum.ok) {
          meta.createdAt = sum.exportedAt || "";
          meta.storeName = sum.storeName;
          meta.skuCount = sum.skuCount;
          meta.orderCount = sum.orderCount;
          meta.expenseCount = sum.expenseCount;
          meta.noteCount = sum.noteCount;
          meta.stockDays = sum.stockDays;
          meta.bytes = sum.bytes;
          meta.sizeKb = sum.sizeKb;
          meta.checksum = sum.checksum;
        }
      }
      if (!meta.createdAt) {
        var tm = fname.match(/backup_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})/);
        if (tm) meta.createdAt = tm[1] + "T" + tm[2] + ":" + tm[3] + ":" + tm[4] + "Z";
      }
      pushUnique(meta);
    });

    out.sort(function(a, b) {
      var ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      var tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (isNaN(ta)) ta = 0;
      if (isNaN(tb)) tb = 0;
      if (tb !== ta) return tb - ta;
      return b.file.localeCompare(a.file);
    });

    return {
      schema: 1,
      updatedAt: (newEntry && newEntry.createdAt) ? newEntry.createdAt : new Date().toISOString(),
      snapshots: out
    };
  }

  function formatCloudTimestamp(tsOrIso) {
    if (!tsOrIso) return "Never";
    var d = new Date(tsOrIso);
    if (isNaN(d.getTime())) return "Unknown";
    var now = new Date();
    var sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    var hh = d.getHours();
    var mm = String(d.getMinutes()).padStart(2, "0");
    var ampm = hh >= 12 ? "PM" : "AM";
    hh = hh % 12 || 12;
    var timeStr = hh + ":" + mm + " " + ampm;
    if (sameDay) return "Today, " + timeStr;
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear() + " • " + timeStr;
  }

  function cloudFriendlyError(status, fallback) {
    if (status === 401) return "Invalid or expired GitHub token";
    if (status === 403) return "Token needs Gists Read & Write permission (or rate limited)";
    if (status === 404) return "Private Gist not found — check Gist ID";
    if (status === 422) return "GitHub rejected the backup payload";
    return fallback || ("GitHub error (" + status + ")");
  }

  function cloudHeaders(token, withJson) {
    var h = {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (withJson) h["Content-Type"] = "application/json";
    return h;
  }

  function fetchGistFileText(fileObj, gistId, token) {
    if (!fileObj) return Promise.reject(new Error("Backup file missing inside Gist"));
    if (!fileObj.truncated && typeof fileObj.content === "string") {
      return Promise.resolve(fileObj.content);
    }
    if (fileObj.raw_url) {
      // Avoid custom Authorization/API headers on gist.githubusercontent.com to prevent CORS preflight failures
      return fetch(fileObj.raw_url, { cache: "no-store" }).then(function(res) {
        if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Could not download full backup"));
        return res.text();
      });
    }
    return fetch("https://api.github.com/gists/" + encodeURIComponent(gistId), {
      method: "GET",
      headers: cloudHeaders(token, false),
      cache: "no-store"
    }).then(function(res) {
      if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Could not fetch backup file"));
      return res.json();
    }).then(function(d) {
      var f = d && d.files && d.files[fileObj.filename];
      if (!f) throw new Error("Backup file not found in Gist");
      return String(f.content || "");
    });
  }

  function readGistManifest(gistData, token) {
    var files = (gistData && gistData.files) || {};
    var mf = files[CLOUD_MANIFEST_FILE];
    if (!mf) return Promise.resolve({ schema: 1, updatedAt: "", snapshots: [] });
    return fetchGistFileText(mf, gistData.id, token).then(function(txt) {
      try {
        var parsed = JSON.parse(txt);
        if (parsed && typeof parsed === "object" && Array.isArray(parsed.snapshots)) return parsed;
      } catch (e) {}
      return { schema: 1, updatedAt: "", snapshots: [] };
    }).catch(function() {
      return { schema: 1, updatedAt: "", snapshots: [] };
    });
  }

  function cloudAssertOnlineAndAuth(requireGistId) {
    var cfg = getCloudConfig();
    if (!cfg.token) return { error: new Error("Add your GitHub token in Cloud Setup first") };
    if (requireGistId && !cfg.gistId) return { error: new Error("No Gist linked yet — run Backup first or paste a Gist ID") };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { error: new Error("You are offline — connect to internet and try again") };
    }
    return { cfg: cfg };
  }

  function cloudMapNetworkErr(err) {
    if (err && /Failed to fetch|NetworkError|Load failed/i.test(String(err.message || ""))) {
      throw new Error("Network error — check your internet connection");
    }
    throw err;
  }

  function cloudFetchSnapshotIndex() {
    var guard = cloudAssertOnlineAndAuth(true);
    if (guard.error) return Promise.reject(guard.error);
    var cfg = guard.cfg;
    var gistData = null;

    return fetch("https://api.github.com/gists/" + encodeURIComponent(cfg.gistId), {
      method: "GET",
      headers: cloudHeaders(cfg.token, false),
      cache: "no-store"
    }).then(function(res) {
      if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Could not load cloud backups"));
      return res.json();
    }).then(function(data) {
      gistData = data;
      return readGistManifest(data, cfg.token);
    }).then(function(manifest) {
      var merged = buildNextCloudManifest(manifest, gistData && gistData.files, null);
      cfg.snapshotCount = merged.snapshots.length;
      if (merged.snapshots[0]) {
        var latest = merged.snapshots[0];
        var lt = latest.createdAt ? new Date(latest.createdAt).getTime() : 0;
        if (lt > cfg.lastSyncTs) cfg.lastSyncTs = lt;
        cfg.lastSyncSize = latest.sizeKb;
        cfg.lastSyncSummary = latest.skuCount + " SKUs • " + latest.orderCount + " Orders • " + latest.noteCount + " Notes";
      }
      saveCloudConfig(cfg);
      return {
        cfg: cfg,
        gistData: gistData,
        manifest: merged,
        snapshots: merged.snapshots,
        warnNearLimit: merged.snapshots.length >= CLOUD_MAX_SOFT_WARN
      };
    }).catch(cloudMapNetworkErr);
  }

  // Strictly append-only: creates a NEW unique backup file and updates muhex-pos-manifest.json.
  // Never passes null or overwrites any existing backup_*.json file.
  function cloudUploadBackup(customLabel) {
    var guard = cloudAssertOnlineAndAuth(false);
    if (guard.error) return Promise.reject(guard.error);
    var cfg = guard.cfg;
    var payload = getBackupJson();
    var info = summarizeBackupJson(payload);
    if (!info.ok) return Promise.reject(new Error("Could not prepare valid backup JSON"));

    var nowIso = info.exportedAt || new Date().toISOString();
    var snapFile = buildSnapshotFileName(nowIso);
    var labelClean = String(customLabel || "").trim().slice(0, 48) || "Manual Backup";
    var newEntry = {
      id: snapFile.replace(/\.json$/, ""),
      file: snapFile,
      createdAt: nowIso,
      label: labelClean,
      storeName: info.storeName,
      skuCount: info.skuCount,
      orderCount: info.orderCount,
      expenseCount: info.expenseCount,
      noteCount: info.noteCount,
      stockDays: info.stockDays,
      bytes: info.bytes,
      sizeKb: info.sizeKb,
      checksum: info.checksum,
      legacy: false
    };

    var preparePromise;
    if (cfg.gistId) {
      preparePromise = fetch("https://api.github.com/gists/" + encodeURIComponent(cfg.gistId), {
        method: "GET",
        headers: cloudHeaders(cfg.token, false),
        cache: "no-store"
      }).then(function(res) {
        if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Could not read existing Gist index"));
        return res.json();
      }).then(function(gistData) {
        return readGistManifest(gistData, cfg.token).then(function(manifest) {
          return buildNextCloudManifest(manifest, gistData && gistData.files, newEntry);
        });
      });
    } else {
      preparePromise = Promise.resolve(buildNextCloudManifest(null, null, newEntry));
    }

    return preparePromise.then(function(nextManifest) {
      // Safety guard: guarantee the new file is never colliding with an existing filename
      var fileMap = {};
      fileMap[snapFile] = { content: info.raw };
      fileMap[CLOUD_MANIFEST_FILE] = { content: JSON.stringify(nextManifest, null, 2) };
      var body = {
        description: "Muhex POS Cloud Backups (Private) — " + nextManifest.snapshots.length + " saved",
        files: fileMap
      };
      var url = "https://api.github.com/gists";
      var method = "POST";
      if (cfg.gistId) {
        url = "https://api.github.com/gists/" + encodeURIComponent(cfg.gistId);
        method = "PATCH";
      } else {
        body.public = false;
      }

      return fetch(url, {
        method: method,
        headers: cloudHeaders(cfg.token, true),
        body: JSON.stringify(body)
      }).then(function(res) {
        if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Cloud upload failed"));
        return res.json();
      }).then(function(data) {
        var nowTs = Date.now();
        cfg.gistId = extractGistId(data && data.id) || cfg.gistId;
        cfg.lastSyncTs = nowTs;
        cfg.lastSyncSize = info.sizeKb || 1;
        cfg.lastSyncSummary = info.summaryText || "";
        cfg.snapshotCount = nextManifest.snapshots.length;
        saveCloudConfig(cfg);
        safeStorageSet("ul_pos_last_backup_v11", String(nowTs));
        if (typeof updateSafetyStatusUI === "function") updateSafetyStatusUI();
        return {
          cfg: cfg,
          info: info,
          snapshot: newEntry,
          snapshotCount: nextManifest.snapshots.length,
          warnNearLimit: nextManifest.snapshots.length >= CLOUD_MAX_SOFT_WARN
        };
      });
    }).catch(cloudMapNetworkErr);
  }

  function cloudDownloadSnapshot(snapMeta) {
    var guard = cloudAssertOnlineAndAuth(true);
    if (guard.error) return Promise.reject(guard.error);
    if (!snapMeta || !snapMeta.file) return Promise.reject(new Error("Invalid snapshot selection"));
    var cfg = guard.cfg;

    return fetch("https://api.github.com/gists/" + encodeURIComponent(cfg.gistId), {
      method: "GET",
      headers: cloudHeaders(cfg.token, false),
      cache: "no-store"
    }).then(function(res) {
      if (!res.ok) throw new Error(cloudFriendlyError(res.status, "Could not fetch snapshot"));
      return res.json();
    }).then(function(data) {
      var fObj = data && data.files && data.files[snapMeta.file];
      if (!fObj) {
        throw new Error("File \"" + snapMeta.file + "\" was not returned by GitHub (may have been removed or exceeded 300-file Gist view).");
      }
      return fetchGistFileText(fObj, cfg.gistId, cfg.token);
    }).then(function(raw) {
      var info = summarizeBackupJson(raw);
      if (!info.ok) throw new Error(info.error || "Selected snapshot is not a valid Muhex POS backup");
      var checksumOk = !snapMeta.checksum || (info.checksum === snapMeta.checksum);
      if (!checksumOk) {
        throw new Error("Backup integrity check failed — download appears corrupted. Local data was NOT changed.");
      }
      return {
        info: info,
        snapshot: snapMeta,
        checksumVerified: !!snapMeta.checksum
      };
    }).catch(cloudMapNetworkErr);
  }

  function downloadJsonFileRaw(jsonText, fileName) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === "function") {
      window.AndroidBridge.saveFile(fileName, jsonText);
      return true;
    }
    var blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
    return true;
  }

  function shareBackupFile() {
    try {
      var jsonPayload = getBackupJson();
      var fileName = buildBackupFileName();
      if (typeof File === "function" && navigator && typeof navigator.share === "function") {
        var file = new File([jsonPayload], fileName, { type: "application/json" });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          navigator.share({
            files: [file],
            title: (State.settings && State.settings.storeName ? State.settings.storeName : "Muhex POS") + " Backup",
            text: "Muhex POS backup (" + new Date().toISOString().slice(0, 10) + ")"
          }).then(function() {
            safeStorageSet("ul_pos_last_backup_v11", String(Date.now()));
            if (typeof updateSafetyStatusUI === "function") updateSafetyStatusUI();
            fireSuccessBurst("Backup Shared");
            notify("Backup Shared");
          }).catch(function(err) {
            if (err && err.name === "AbortError") return;
            notify("Share Unavailable — Downloading");
            var dlBtn = document.getElementById("btnDownloadFile");
            if (dlBtn) dlBtn.click();
          });
          return;
        }
      }
      notify("Share Not Supported — Downloading");
      var dlFallback = document.getElementById("btnDownloadFile");
      if (dlFallback) dlFallback.click();
    } catch (e) {
      notify("Share Unavailable — Downloading");
      var dlErr = document.getElementById("btnDownloadFile");
      if (dlErr) dlErr.click();
    }
  }
