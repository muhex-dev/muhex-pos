  function renderCatalogView() {
    updateSafetyStatusUI();
    var cList = document.getElementById("catalogList");
    var cBadge = document.getElementById("catalogCountBadge");
    var catSearch = (document.getElementById("inpCatalogSearch").value || "").toLowerCase().trim();
    var clearCatBtn = document.getElementById("btnClearCatalogSearch");
    if (clearCatBtn) clearCatBtn.style.display = catSearch ? "inline-flex" : "none";
    stopAutoScrollLoop(cList);
    cList.innerHTML = "";

    var visibleCatalog = State.products.filter(function(p) {
      if (!catSearch) return true;
      var cName = getProductCategory(p).toLowerCase();
      return p.name.toLowerCase().indexOf(catSearch) !== -1 || cName.indexOf(catSearch) !== -1;
    });

    var hiddenCount = State.products.filter(function(p) { return p.hidden; }).length;
    if (cBadge) cBadge.textContent = hiddenCount > 0 ? (visibleCatalog.length + " (" + hiddenCount + " hidden)") : String(visibleCatalog.length);

    if (visibleCatalog.length === 0) {
      cList.innerHTML = '<div class="empty-state">Empty</div>';
      return;
    }

    visibleCatalog.forEach(function(p, visIdx) {
      var pk = Math.max(1, p.pack || 1);
      var pcRate = getPiecePrice(p);
      var ctnRate = round2(pcRate * pk);
      var catName = getProductCategory(p);
      var row = document.createElement("div");
      row.className = "catalog-row" + (p.hidden ? " is-hidden-sku" : "");

      var leftWrap = document.createElement("div");
      leftWrap.style.cssText = "display:flex; align-items:center; gap:7px; min-width:0;";

      var dragHandle = document.createElement("span");
      dragHandle.className = "drag-handle-ico";
      dragHandle.title = "Drag to reorder";
      dragHandle.innerHTML = uiIcon("grip", "ui-ico-md");

      var infoDiv = document.createElement("div");
      infoDiv.style.minWidth = "0";
      infoDiv.innerHTML = "<div style='display:flex; align-items:center; gap:6px; flex-wrap:wrap;'><span style='font-weight:800; font-size:12.5px;'>" + escHtml(p.name) + "</span>" + (catName ? "<span class='tag t-bank' style='font-size:9px; padding:1px 5px;'>" + escHtml(catName) + "</span>" : "") + (p.hidden ? "<span class='tag t-cred' style='font-size:9px; padding:1px 5px;'>Hidden</span>" : "") + "</div><div style='font-size:11px; color:var(--muted); margin-top:2px; font-variant-numeric:tabular-nums;'><strong>" + fmt(pcRate) + "/pc</strong> • " + fmt(ctnRate) + "/ctn (" + pk + ")</div>";

      leftWrap.appendChild(dragHandle);
      leftWrap.appendChild(infoDiv);
      row.appendChild(leftWrap);

      attachReorderHandlers(row, dragHandle, p.id, cList, ".catalog-row");

      var acts = document.createElement("div");
      acts.className = "row-auto";

      var bEye = document.createElement("button");
      bEye.type = "button";
      bEye.className = "btn-eye-toggle" + (p.hidden ? " is-hidden" : "");
      bEye.title = p.hidden ? "Unhide item" : "Hide out-of-stock item";
      bEye.innerHTML = p.hidden
        ? '<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      bEye.onclick = function() {
        p.hidden = !p.hidden;
        saveStorage();
        render();
        notify(p.hidden ? "Hidden from POS & Stock" : "Visible in POS & Stock");
      };

      acts.appendChild(bEye);
      var bEdit = document.createElement("button");
      bEdit.type = "button";
      bEdit.className = "btn-mini b-edit";
      bEdit.textContent = "Edit";
      bEdit.onclick = function() {
        document.getElementById("skuName").value = p.name;
        document.getElementById("skuCategory").value = catName;
        document.getElementById("skuPrice").value = round4(pcRate);
        document.getElementById("skuPack").value = pk;
        document.getElementById("editSkuId").value = p.id;
        document.getElementById("lblSkuForm").textContent = "Edit Product";
        document.getElementById("btnCancelSkuEdit").style.display = "inline-flex";
        document.getElementById("view-products").scrollTo(0, 0);
      };
      var bDel = document.createElement("button");
      bDel.type = "button";
      bDel.className = "btn-mini b-del";
      bDel.setAttribute("aria-label", "Delete product");
      bDel.innerHTML = uiIcon("x", "ui-ico-xs");
      bDel.onclick = function() {
        requireConfirmation(this, "Del?", function() {
          saveSafetySnapshot("Delete SKU");
          State.products = State.products.filter(function(x) { return x.id !== p.id; });
          State.cart = State.cart.filter(function(cItem) { return String(cItem.key || "").indexOf(String(p.id) + "_") !== 0; });
          if (State.activeProdId === p.id) State.activeProdId = State.products[0] ? State.products[0].id : null;
          saveStorage();
          render();
          notify("Deleted");
        });
      };
      acts.appendChild(bEdit);
      acts.appendChild(bDel);
      row.appendChild(acts);
      cList.appendChild(row);
    });
  }

