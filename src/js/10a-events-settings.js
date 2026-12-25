  function bindSettingsAndModalEvents() {
    document.getElementById("btnConfirmCancel").onclick = closeConfirmModal;
    document.getElementById("appConfirmModal").onclick = function(e) {
      if (e.target === this) closeConfirmModal();
    };
    document.getElementById("btnConfirmOk").onclick = function() {
      var fn = _pendingConfirmFn;
      closeConfirmModal();
      if (fn) fn();
    };
    document.getElementById("btnSettingsThemeToggle").onclick = toggleGlobalTheme;

    document.getElementById("themeSurfaceGrid").onclick = function(e) {
      var btn = e.target.closest("[data-surface]");
      if (!btn) return;
      var surf = btn.getAttribute("data-surface") || "light";
      State.settings.surfaceTheme = surf;
      var isDarkSurf = (surf === "dark" || surf === "amoled");
      applyAppTheme(isDarkSurf);
      safeStorageSet("ul_pos_theme_v11", isDarkSurf ? "dark" : "light");
      saveStorage();
      haptic(8);
      notify("Theme: " + btn.textContent.trim());
    };

    document.getElementById("themeAccentGrid").onclick = function(e) {
      var btn = e.target.closest("[data-accent]");
      if (!btn) return;
      var acc = btn.getAttribute("data-accent") || "blue";
      State.settings.accentTheme = acc;
      applyAppTheme(State.settings.surfaceTheme === "dark" || State.settings.surfaceTheme === "amoled");
      saveStorage();
      haptic(8);
      notify("Accent: " + btn.textContent.trim());
    };

    document.querySelectorAll("[data-jump-tab]").forEach(function(tile) {
      tile.onclick = function() {
        var t = this.getAttribute("data-jump-tab");
        if (t) switchView(t);
      };
    });

    document.getElementById("inpSettingStoreName").oninput = function() {
      State.settings.storeName = (this.value || "").trim() || "Muhex POS";
      var brandEl = document.getElementById("brandTitleText");
      if (brandEl) brandEl.textContent = State.settings.storeName;
      saveStorage();
    };

    document.getElementById("inpSettingCurrency").oninput = function() {
      State.settings.currency = (this.value || "").trim().toUpperCase().slice(0, 6) || "ETB";
      var currEl = document.getElementById("posCurrencyBadge");
      if (currEl) currEl.textContent = State.settings.currency;
      saveStorage();
    };

    document.getElementById("btnSettingsShareBackup").onclick = shareBackupFile;

    document.getElementById("btnSettingsDownloadBackup").onclick = function() {
      document.getElementById("btnDownloadFile").click();
    };

    document.getElementById("btnSettingsCopyBackup").onclick = function() {
      copyTextUniversal(getBackupJson(), function(ok) {
        notify(ok ? "Backup Copied" : "Copy Failed");
      });
    };

    document.getElementById("btnSettingsRestoreBackup").onclick = function() {
      document.getElementById("btnOpenFile").click();
    };

    document.getElementById("inpSettingRepName").oninput = function() {
      State.settings.repName = (this.value || "").trim();
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingReceiptFooter").oninput = function() {
      State.settings.receiptFooter = (this.value || "").trim();
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingDailyTarget").oninput = function() {
      State.settings.dailyTarget = sanitizePositiveNumber(this.value, 2);
      debouncedSaveStorage(300);
    };

    document.getElementById("inpSettingBankChips").oninput = function() {
      State.settings.bankChips = (this.value || "").trim() || "Telebirr, CBE, Awash, BOA";
      syncDynamicSettingsUI();
      debouncedSaveStorage(300);
    };

    document.getElementById("chkRequireShopDebt").onchange = function() {
      State.settings.requireShopForDebt = !!this.checked;
      saveStorage();
      notify(this.checked ? "Shop Required for Debt" : "Shop Optional for Debt");
    };

    document.getElementById("chkAutoPullYRet").onchange = function() {
      State.settings.autoPullYRet = !!this.checked;
      saveStorage();
      notify(this.checked ? "Auto Y.Return On" : "Auto Y.Return Off");
    };

    document.getElementById("chkSettingHaptics").onchange = function() {
      State.settings.haptics = !!this.checked;
      saveStorage();
      if (this.checked) haptic(12);
      notify(this.checked ? "Haptics On" : "Haptics Off");
    };

    document.getElementById("chkSettingReduceMotion").onchange = function() {
      State.settings.reduceMotion = !!this.checked;
      syncDynamicSettingsUI();
      saveStorage();
      notify(this.checked ? "Animations Reduced" : "Animations On");
    };

    document.getElementById("segDefaultUnit").onclick = function(e) {
      var btn = e.target.closest("[data-du]");
      if (!btn) return;
      State.settings.defaultUnit = btn.getAttribute("data-du") || "ctn";
      saveStorage();
      renderSettingsView();
      notify("Default Unit Updated");
    };

    document.getElementById("segDefaultLayout").onclick = function(e) {
      var btn = e.target.closest("[data-dl]");
      if (!btn) return;
      var nextLay = btn.getAttribute("data-dl") || "grid";
      State.settings.defaultPosLayout = nextLay;
      State.posLayout = nextLay;
      saveStorage();
      renderSettingsView();
      notify("POS Layout: " + (nextLay === "list" ? "List" : "Cards"));
    };

    // PIN Lock controller
    var _pinEntry = "";
    function updatePinDots(isErr) {
      var wrap = document.getElementById("pinDotsWrap");
      var dots = document.querySelectorAll("#pinDotsWrap .pin-dot");
      dots.forEach(function(d, idx) {
        d.classList.toggle("filled", idx < _pinEntry.length);
        d.classList.toggle("is-err", !!isErr);
      });
      if (isErr && wrap) triggerPulseClass(wrap, "pin-shake");
    }
    function openPinLock() {
      if (!hasActivePin()) return;
      _pinEntry = "";
      updatePinDots(false);
      var tEl = document.getElementById("pinLockTitle");
      if (tEl) tEl.textContent = (State.settings.storeName || "Muhex POS") + " Locked";
      var ov = document.getElementById("pinLockOverlay");
      if (ov) ov.classList.add("open");
    }

    document.getElementById("pinPadGrid").onclick = function(e) {
      var kBtn = e.target.closest("[data-pk]");
      if (!kBtn) return;
      var k = kBtn.getAttribute("data-pk");
      haptic(8);
      if (k === "C") {
        _pinEntry = "";
        updatePinDots(false);
      } else if (k === "B") {
        _pinEntry = _pinEntry.slice(0, -1);
        updatePinDots(false);
      } else if (/^\d$/.test(k) && _pinEntry.length < 4) {
        _pinEntry += k;
        updatePinDots(false);
        if (_pinEntry.length === 4) {
          if (verifyPinMatch(_pinEntry)) {
            document.getElementById("pinLockOverlay").classList.remove("open");
            _pinEntry = "";
            notify("Unlocked");
          } else {
            updatePinDots(true);
            setTimeout(function() {
              _pinEntry = "";
              updatePinDots(false);
            }, 420);
          }
        }
      }
    };

    document.getElementById("btnSavePin").onclick = function() {
      var inp = document.getElementById("inpSettingPin");
      var val = String(inp.value || "").replace(/[^0-9]/g, "");
      if (val.length !== 4) return notify("Enter 4 Digits");
      State.settings.pinCode = hashPin(val);
      inp.value = "";
      saveStorage();
      renderSettingsView();
      notify("PIN Enabled");
    };

    document.getElementById("btnLockNow").onclick = openPinLock;

    document.getElementById("btnClearPin").onclick = function() {
      requireConfirmation(this, "Remove PIN?", function() {
        State.settings.pinCode = "";
        saveStorage();
        renderSettingsView();
        notify("PIN Removed");
      });
    };

    document.getElementById("btnResetSettings").onclick = function() {
      requireConfirmation(this, "Reset?", function() {
        State.settings = {
          storeName: "Muhex POS",
          currency: "ETB",
          repName: "",
          receiptFooter: "",
          defaultUnit: "ctn",
          defaultPosLayout: "grid",
          dailyTarget: 0,
          requireShopForDebt: true,
          autoPullYRet: true,
          bankChips: "Telebirr, CBE, Awash, BOA",
          haptics: true,
          reduceMotion: false,
          pinCode: "",
          surfaceTheme: "light",
          accentTheme: "blue",
          calendarMode: "gc"
        };
        applyAppTheme(false);
        State.posLayout = "grid";
        saveStorage();
        render();
        notify("Settings Reset");
      });
    };

    if (hasActivePin()) {
      openPinLock();
    }

    document.getElementById("btnCopyDevEmail").onclick = function() {
      copyTextUniversal("Muhex07@gmail.com", function() { notify("Email Copied"); });
    };

    document.getElementById("btnCopyDevPhone").onclick = function() {
      copyTextUniversal("+251 90 956 5685", function() { notify("Phone Copied"); });
    };

    // Strict input guards against negative numbers and multiple decimals
    ["expAmt", "cusPrice", "cusQty", "inpUniQty", "payAmountInput", "skuPrice", "skuPack", "inpSettingDailyTarget"].forEach(function(id) {
      enforceSingleDecimalInput(document.getElementById(id), false);
    });

    // Private GitHub Gist immutable cloud backup handlers
    var _cloudBusy = false;
    var _pendingCloudRes = null;
    var _cachedSnapshots = [];
    var _cachedWarnLimit = false;
    function setCloudMsg(text, kind) {
      var el = document.getElementById("cloudInlineMsg");
      if (!el) return;
      el.className = "cloud-inline-msg" + (kind ? (" " + kind) : "");
      el.textContent = text || "";
    }
    function setCloudBusy(busy, label) {
      _cloudBusy = !!busy;
      var btnBak = document.getElementById("btnCloudBackupNow");
      var btnRes = document.getElementById("btnCloudRestore");
      if (busy) {
        if (btnBak) { btnBak.disabled = true; if (label === "backup") btnBak.textContent = "Saving…"; }
        if (btnRes) { btnRes.disabled = true; if (label === "restore") btnRes.textContent = "Loading…"; }
      } else {
        renderCloudBackupUI();
      }
    }
    function closeCloudModal() {
      var m = document.getElementById("cloudRestoreModal");
      if (m) m.classList.remove("open");
      _pendingCloudRes = null;
    }
    function openCloudSnapshotPicker(snapshots, warnNearLimit) {
      _pendingCloudRes = null;
      _cachedSnapshots = Array.isArray(snapshots) ? snapshots : [];
      _cachedWarnLimit = !!warnNearLimit;
      document.getElementById("cloudRestoreTitle").textContent = "Choose Backup (" + _cachedSnapshots.length + ")";
      var warnEl = document.getElementById("cloudModalWarn");
      if (warnEl) {
        if (warnNearLimit) {
          warnEl.className = "cloud-inline-msg is-warn";
          warnEl.textContent = "250+ backups stored in this Gist. Nothing was deleted — consider linking a fresh Gist soon so GitHub keeps all files visible.";
        } else {
          warnEl.className = "cloud-inline-msg";
          warnEl.textContent = "";
        }
      }
      var listSub = document.getElementById("cloudListSubtitle");
      if (listSub) {
        listSub.textContent = _cachedSnapshots.length > 0
          ? "Every backup stays saved permanently. Tap one to inspect and restore."
          : "No cloud backups found in this Gist yet.";
      }
      var listEl = document.getElementById("cloudRevList");
      if (_cachedSnapshots.length === 0) {
        listEl.innerHTML = '<div class="cloud-status-sub" style="padding:12px 4px; text-align:center;">Tap Backup Now to save your first snapshot.</div>';
      } else {
        listEl.innerHTML = _cachedSnapshots.map(function(snap, idx) {
          var isLatest = idx === 0;
          var badges = "";
          if (isLatest) badges += '<span class="tag t-cash">Latest</span>';
          if (snap.legacy) badges += '<span class="tag t-debt">Legacy</span>';
          var countsTxt = (snap.skuCount || snap.orderCount || snap.noteCount || snap.expenseCount)
            ? (snap.skuCount + " SKUs • " + snap.orderCount + " Orders • " + snap.noteCount + " Notes • " + snap.sizeKb + " KB")
            : (snap.sizeKb + " KB • Tap to inspect");
          return '<button type="button" class="cloud-rev-item' + (isLatest ? " is-latest" : "") + '" data-snap-idx="' + idx + '">' +
            '<div style="min-width:0; flex:1;">' +
              '<div class="cloud-rev-top"><span class="cloud-rev-label">' + escHtml(snap.label || "Backup") + '</span>' + badges + '</div>' +
              '<div class="cloud-rev-date">' + escHtml(formatCloudTimestamp(snap.createdAt)) + '</div>' +
              '<div class="cloud-rev-meta">' + escHtml(countsTxt) + '</div>' +
            '</div>' +
            '<span class="tag t-bank">Select</span></button>';
        }).join("");
      }
      document.getElementById("cloudRestoreBody").style.display = "none";
      document.getElementById("cloudHistoryBody").style.display = "block";
      document.getElementById("cloudRestoreModal").classList.add("open");
    }
    function openCloudRestorePreview(res) {
      _pendingCloudRes = res;
      var snap = res.snapshot || {};
      var info = res.info;
      document.getElementById("cloudRestoreTitle").textContent = snap.label || "Backup Preview";
      document.getElementById("cloudRestoreSubtitle").textContent = formatCloudTimestamp(snap.createdAt || info.exportedAt) + " • " + info.sizeKb + " KB • " + info.storeName;
      var tagEl = document.getElementById("lblCloudIntegrityTag");
      if (tagEl) {
        tagEl.style.display = res.checksumVerified ? "inline-flex" : "none";
        tagEl.textContent = "Verified";
      }
      document.getElementById("cloudMetaSkus").textContent = String(info.skuCount);
      document.getElementById("cloudMetaOrders").textContent = String(info.orderCount);
      document.getElementById("cloudMetaExpenses").textContent = String(info.expenseCount);
      document.getElementById("cloudMetaNotes").textContent = String(info.noteCount);
      document.getElementById("cloudRestoreBody").style.display = "block";
      document.getElementById("cloudHistoryBody").style.display = "none";
      document.getElementById("cloudRestoreModal").classList.add("open");
    }
    function runCloudUploadNow() {
      var lblInp = document.getElementById("inpCloudBackupLabel");
      var customLabel = lblInp ? String(lblInp.value || "").trim() : "";
      setCloudMsg("", "");
      setCloudBusy(true, "backup");
      cloudUploadBackup(customLabel).then(function(res) {
        if (lblInp) lblInp.value = "";
        setCloudBusy(false);
        var msg = "Saved snapshot #" + res.snapshotCount + " (" + res.info.sizeKb + " KB). Previous backups kept safe.";
        if (res.warnNearLimit) msg += " Note: 250+ backups stored — consider starting a fresh Gist soon.";
        setCloudMsg(msg, res.warnNearLimit ? "is-warn" : "is-ok");
        fireSuccessBurst("Snapshot Saved");
        notify("Backup #" + res.snapshotCount + " Saved");
      }).catch(function(err) {
        setCloudBusy(false);
        setCloudMsg(err.message || "Cloud backup failed.", "is-err");
        notify("Backup Failed");
      });
    }

    document.getElementById("btnCloudModalClose").onclick = closeCloudModal;
    document.getElementById("cloudRestoreModal").onclick = function(e) {
      if (e.target === this) closeCloudModal();
    };
    document.getElementById("btnCloudBackToList").onclick = function() {
      openCloudSnapshotPicker(_cachedSnapshots, _cachedWarnLimit);
    };

    document.getElementById("btnCloudToggleSetup").onclick = function() {
      var panel = document.getElementById("cloudSetupPanel");
      var chev = document.getElementById("lblCloudSetupChev");
      var open = panel.style.display === "none";
      panel.style.display = open ? "flex" : "none";
      this.setAttribute("aria-expanded", open ? "true" : "false");
      if (chev) chev.innerHTML = open ? "&#9652;" : "&#9662;";
      if (open) renderCloudBackupUI();
    };

    document.getElementById("btnCloudToggleTokenVis").onclick = function() {
      var inp = document.getElementById("inpCloudToken");
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      this.textContent = show ? "Hide" : "Show";
    };

    document.getElementById("btnCloudSaveCfg").onclick = function() {
      var tok = String(document.getElementById("inpCloudToken").value || "").trim();
      var rawGist = String(document.getElementById("inpCloudGistId").value || "").trim();
      if (!tok) {
        setCloudMsg("Paste a GitHub token with Gist read/write permission.", "is-err");
        return notify("Enter Token");
      }
      var parsedGist = rawGist ? extractGistId(rawGist) : "";
      if (rawGist && !parsedGist) {
        setCloudMsg("That Gist ID or URL looks invalid. Leave it blank to create a new private Gist.", "is-err");
        return notify("Invalid Gist ID");
      }
      var prev = getCloudConfig();
      var sameGist = parsedGist && parsedGist === prev.gistId;
      saveCloudConfig({
        token: tok,
        gistId: parsedGist,
        lastSyncTs: sameGist ? prev.lastSyncTs : 0,
        lastSyncSize: sameGist ? prev.lastSyncSize : 0,
        lastSyncSummary: sameGist ? prev.lastSyncSummary : "",
        snapshotCount: sameGist ? prev.snapshotCount : 0
      });
      setCloudMsg(parsedGist ? "Connected to private Gist " + parsedGist.slice(0, 8) + "… Tap Restore to view saved backups." : "Token saved! Tap Backup Now to create your private Gist.", "is-ok");
      renderCloudBackupUI();
      notify("Cloud Saved");
    };

    document.getElementById("btnCloudCopyGistId").onclick = function() {
      var cfg = getCloudConfig();
      if (!cfg.gistId) return notify("No Gist ID");
      copyTextUniversal(cfg.gistId, function(ok) {
        notify(ok ? "Gist ID Copied" : "Copy Failed");
      });
    };

    document.getElementById("btnCloudDisconnect").onclick = function() {
      showConfirmModal(
        "Disconnect Cloud Backup?",
        "This removes the GitHub token and Gist link from this phone only. Your local data and every cloud backup stay completely safe.",
        "Disconnect",
        true,
        function() {
          clearCloudConfig();
          document.getElementById("inpCloudToken").value = "";
          document.getElementById("inpCloudGistId").value = "";
          setCloudMsg("Disconnected from this device.", "");
          renderCloudBackupUI();
          notify("Cloud Disconnected");
        }
      );
    };

    document.getElementById("btnCloudBackupNow").onclick = function() {
      if (_cloudBusy) return;
      var cfg = getCloudConfig();
      if (!cfg.token) {
        var panel = document.getElementById("cloudSetupPanel");
        if (panel && panel.style.display === "none") document.getElementById("btnCloudToggleSetup").click();
        return notify("Add Token First");
      }
      var isEmpty = State.products.length === 0 && State.history.length === 0 && State.expenses.length === 0;
      if (isEmpty) {
        showConfirmModal(
          "Save Empty Backup?",
          "This phone currently has 0 products, 0 orders, and 0 expenses. Older cloud backups will stay untouched. Continue?",
          "Save Anyway",
          false,
          runCloudUploadNow
        );
        return;
      }
      runCloudUploadNow();
    };

    document.getElementById("btnCloudRestore").onclick = function() {
      if (_cloudBusy) return;
      setCloudMsg("", "");
      setCloudBusy(true, "restore");
      cloudFetchSnapshotIndex().then(function(res) {
        setCloudBusy(false);
        openCloudSnapshotPicker(res.snapshots, res.warnNearLimit);
      }).catch(function(err) {
        setCloudBusy(false);
        setCloudMsg(err.message || "Could not load saved cloud backups.", "is-err");
        notify("Fetch Failed");
      });
    };

    document.getElementById("cloudRevList").onclick = function(e) {
      var btn = e.target.closest("[data-snap-idx]");
      if (!btn || _cloudBusy) return;
      var idx = parseInt(btn.getAttribute("data-snap-idx"), 10);
      var snap = _cachedSnapshots[idx];
      if (!snap) return;
      setCloudBusy(true, "restore");
      btn.style.opacity = "0.6";
      var tag = btn.querySelector(".tag.t-bank");
      if (tag) tag.textContent = "Loading…";
      cloudDownloadSnapshot(snap).then(function(res) {
        setCloudBusy(false);
        openCloudRestorePreview(res);
      }).catch(function(err) {
        setCloudBusy(false);
        btn.style.opacity = "";
        if (tag) tag.textContent = "Select";
        var warnEl = document.getElementById("cloudModalWarn");
        if (warnEl) {
          warnEl.className = "cloud-inline-msg is-err";
          warnEl.textContent = err.message || "Could not download this backup.";
        }
        notify("Download Failed");
      });
    };

    document.getElementById("btnCloudDoMerge").onclick = function() {
      if (!_pendingCloudRes) return;
      var snap = _pendingCloudRes.snapshot || {};
      var raw = _pendingCloudRes.info.raw;
      closeCloudModal();
      if (restoreFromJsonString(raw, true)) {
        setCloudMsg("Merged \"" + (snap.label || "Backup") + "\" (" + formatCloudTimestamp(snap.createdAt) + ") into local data.", "is-ok");
      }
    };

    document.getElementById("btnCloudDoReplace").onclick = function() {
      if (!_pendingCloudRes) return;
      var snap = _pendingCloudRes.snapshot || {};
      var info = _pendingCloudRes.info;
      closeCloudModal();
      showConfirmModal(
        "Replace All Local Data?",
        "Replace current data with \"" + (snap.label || "Backup") + "\" (" + info.summaryText + ")? A local safety snapshot is saved first.",
        "Replace All",
        true,
        function() {
          if (restoreFromJsonString(info.raw, false)) {
            setCloudMsg("Restored \"" + (snap.label || "Backup") + "\" (" + formatCloudTimestamp(snap.createdAt) + ").", "is-ok");
          }
        }
      );
    };

    document.getElementById("btnCloudSaveCopy").onclick = function() {
      if (!_pendingCloudRes) return;
      var snap = _pendingCloudRes.snapshot || {};
      var fname = snap.file || buildBackupFileName();
      downloadJsonFileRaw(_pendingCloudRes.info.raw, fname);
      notify("Backup Copy Saved");
    };

    window.addEventListener("online", renderCloudBackupUI);
    window.addEventListener("offline", renderCloudBackupUI);

  }

