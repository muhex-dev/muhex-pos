  function bindCatalogBackupEvents() {
    document.getElementById("btnClearCatalogSearch").onclick = function() {
      document.getElementById("inpCatalogSearch").value = "";
      render();
    };

    document.getElementById("btnCancelSkuEdit").onclick = resetSkuForm;

    document.getElementById("btnSaveSku").onclick = function() {
      var n = document.getElementById("skuName").value.trim();
      var cat = document.getElementById("skuCategory").value.trim();
      var pcP = sanitizePositiveNumber(document.getElementById("skuPrice").value, 4);
      var pk = Math.max(1, parseInt(document.getElementById("skuPack").value, 10) || 1);
      var editId = document.getElementById("editSkuId").value;
      if (!n || pcP <= 0) return notify("Enter Name & Price");
      cat = cat ? formatCategoryLabel(cat) : "";
      var ctnP = round2(pcP * pk);
      if (editId) {
        State.products.forEach(function(x) {
          if (String(x.id) === String(editId)) {
            x.name = n; x.category = cat; x.pcPrice = pcP; x.price = ctnP; x.pack = pk;
            State.cart.forEach(function(cItem) {
              var prefix = String(x.id) + "_";
              if (String(cItem.key || "").indexOf(prefix) === 0) {
                var pcs = getCartItemPieces(cItem, x);
                var cspsStr = piecesToCtnPcInput(pcs, pk);
                cItem.key = getProductCartKey(x);
                cItem.name = n;
                cItem.price = round4(pcP);
                cItem.pack = pk;
                cItem.pieces = pcs;
                cItem.csps = cspsStr;
                cItem.qty = parseFloat(cspsStr) || 0;
                cItem.total = round2(pcs * pcP);
              }
            });
          }
        });
      } else {
        var newId = generateUid();
        State.products.unshift({ id: newId, name: n, category: cat, pcPrice: pcP, price: ctnP, pack: pk, unit: (State.settings.defaultUnit || "ctn"), hidden: false });
        State.activeProdId = newId;
      }
      resetSkuForm();
      saveStorage();
      render();
      notify("Saved");
    };

    document.getElementById("btnDownloadFile").onclick = function() {
      try {
        var jsonPayload = getBackupJson();
        var safeStore = ((State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex_POS").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Muhex_POS";
        var fileName = safeStore + "_Backup_" + new Date().toISOString().slice(0, 10) + ".json";
        safeStorageSet("ul_pos_last_backup_v11", String(Date.now()));
        updateSafetyStatusUI();
        if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === "function") {
          window.AndroidBridge.saveFile(fileName, jsonPayload);
          notify("Backup Saved");
          return;
        }
        var blob = new Blob([jsonPayload], { type: "application/json;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
        fireSuccessBurst("Backup Saved"); notify("Downloaded");
      } catch (e) {
        document.getElementById("btnExportText").click();
      }
    };

    document.getElementById("btnOpenFile").onclick = function() {
      document.getElementById("inpBackupFile").value = "";
      document.getElementById("inpBackupFile").click();
    };

    document.getElementById("inpBackupFile").onchange = function(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function(ev) { restoreFromJsonString(ev.target.result, false); };
      r.onerror = function() { notify("Could not read file"); };
      r.readAsText(f);
    };

    document.getElementById("btnExportText").onclick = function() {
      var p = getBackupJson();
      document.getElementById("importTextBox").style.display = "none";
      document.getElementById("exportTextBox").style.display = "block";
      document.getElementById("outBackupText").value = p;
      copyTextUniversal(p, function(ok) { notify(ok ? "Copied" : "Select & Copy"); });
    };

    document.getElementById("btnImportText").onclick = function() {
      document.getElementById("exportTextBox").style.display = "none";
      document.getElementById("importTextBox").style.display = "block";
    };

    document.getElementById("btnRestoreModeMerge").onclick = function() {
      if (restoreFromJsonString(document.getElementById("inpRestoreText").value, true)) {
        document.getElementById("inpRestoreText").value = "";
        document.getElementById("importTextBox").style.display = "none";
      }
    };

    document.getElementById("btnRestoreModeReplace").onclick = function() {
      requireConfirmation(this, "Overwrite?", function() {
        if (restoreFromJsonString(document.getElementById("inpRestoreText").value, false)) {
          document.getElementById("inpRestoreText").value = "";
          document.getElementById("importTextBox").style.display = "none";
        }
      });
    };

    document.getElementById("btnUndoRecovery").onclick = function() {
      requireConfirmation(this, "Undo?", function() {
        var stack = safeStorageGet("ul_pos_safety_stack_v11", []);
        var snap = (Array.isArray(stack) && stack.length > 0) ? stack.shift() : safeStorageGet("ul_pos_safety_snap_v11", null);
        if (!snap || !snap.data) return notify("No Snapshot");
        if (Array.isArray(stack) && stack.length > 0) {
          safeStorageSet("ul_pos_safety_stack_v11", stack);
          try { localStorage.removeItem("ul_pos_safety_snap_v11"); } catch (e) {}
        } else {
          try {
            localStorage.removeItem("ul_pos_safety_stack_v11");
            localStorage.removeItem("ul_pos_safety_snap_v11");
          } catch (e) {}
        }
        restoreFromJsonString(snap.data, false, true);
        notify("Recovered: " + (snap.reason || "State"));
      });
    };

  }

