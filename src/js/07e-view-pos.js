  function renderPosView(totals) {
    var posGrid = document.getElementById("posGrid");
    var isList = State.posLayout === "list";
    posGrid.classList.toggle("is-list-mode", isList);
    var layBtn = document.getElementById("posLayoutToggle");
    if (layBtn) {
      layBtn.innerHTML = uiIcon(isList ? "grid" : "list", "ui-ico-lg");
      layBtn.title = isList ? "Switch to Cards" : "Switch to List";
    }
    var q = (document.getElementById("inpFilter").value || "").toLowerCase();

    var filteredProducts = State.products.filter(function(p) {
      if (p.hidden) return false;
      var pCat = getProductCategory(p).toLowerCase();
      if (State.activeCategory !== "all" && pCat !== State.activeCategory.toLowerCase()) return false;
      if (q && p.name.toLowerCase().indexOf(q) === -1 && pCat.indexOf(q) === -1) return false;
      return true;
    });

    var currentTarget = getActiveTarget();
    var listSig = (isList ? "list" : "grid") + "::" + filteredProducts.map(function(p) { return p.id + ":" + p.name; }).join("|");
    var canPatchInPlace = filteredProducts.length > 0
      && posGrid.getAttribute("data-pos-sig") === listSig
      && posGrid.querySelectorAll(".pos-item").length === filteredProducts.length;

    if (canPatchInPlace) {
      filteredProducts.forEach(function(p) {
        var card = posGrid.querySelector('.pos-item[data-pid="' + p.id + '"]');
        if (!card) return;
        var u = getUnitRate(p);
        var pk = Math.max(1, p.pack || 1);
        var existingCart = findProductCartItem(p);
        var inCartPcs = existingCart ? getCartItemPieces(existingCart, p) : 0;
        var inCartCsPs = inCartPcs > 0 ? piecesToCtnPcInput(inCartPcs, pk) : "0";
        var uMode = p.unit || "ctn";
        var unitCode = uMode === "pc" ? "PS" : (uMode === "doz" ? "DOZ" : "CS");
        var isTarget = currentTarget && currentTarget.mode === "product" && currentTarget.prod.id === p.id;

        card.classList.toggle("selected", inCartPcs > 0);
        card.classList.toggle("active-target", !!isTarget);

        var top = card.querySelector(".pos-top-row");
        var qBadge = top ? top.querySelector(".pos-qty-badge") : null;
        if (inCartPcs > 0) {
          if (!qBadge && top) {
            qBadge = document.createElement("span");
            qBadge.className = "pos-qty-badge";
            top.appendChild(qBadge);
            qBadge.textContent = inCartCsPs;
            if (!isReducedMotion()) triggerPulseClass(qBadge, "badge-pop");
          } else if (qBadge && qBadge.textContent !== inCartCsPs) {
            qBadge.textContent = inCartCsPs;
            if (!isReducedMotion()) triggerPulseClass(qBadge, "badge-pop");
          }
        } else if (qBadge && qBadge.parentNode) {
          qBadge.parentNode.removeChild(qBadge);
        }

        var rateEl = card.querySelector(".pos-rate");
        var newRateTxt = fmt(u.rate);
        if (rateEl && rateEl.textContent !== newRateTxt) rateEl.textContent = newRateTxt;

        var unitLbl = card.querySelector(".unit-cycle-btn span");
        if (unitLbl && unitLbl.textContent !== unitCode) unitLbl.textContent = unitCode;
      });
    } else {
      posGrid.innerHTML = "";
      posGrid.setAttribute("data-pos-sig", listSig);
      if (filteredProducts.length === 0) {
        posGrid.innerHTML = '<div class="empty-state" style="grid-column: span 2;">Empty</div>';
      }

      var posFrag = document.createDocumentFragment();
      filteredProducts.forEach(function(p) {
        var u = getUnitRate(p);
        var pk = Math.max(1, p.pack || 1);
        var key = getProductCartKey(p);
        var existingCart = findProductCartItem(p);
        var inCartPcs = existingCart ? getCartItemPieces(existingCart, p) : 0;
        var inCartCsPs = inCartPcs > 0 ? piecesToCtnPcInput(inCartPcs, pk) : "0";

        var uMode = p.unit || "ctn";
        var unitCode = uMode === "pc" ? "PS" : (uMode === "doz" ? "DOZ" : "CS");
        var isTarget = currentTarget && currentTarget.mode === "product" && currentTarget.prod.id === p.id;
        var card = document.createElement("div");
        card.className = "pos-item" + (inCartPcs > 0 ? " selected" : "") + (isTarget ? " active-target" : "");
        card.setAttribute("data-pid", String(p.id));

        card.onclick = function() {
          var liveProd = State.products.find(function(x) { return x.id === p.id; }) || p;
          var liveKey = getProductCartKey(liveProd);
          var wasAlreadyTarget = (State.activeProdId === liveProd.id && (!State.activeCartKey || State.activeCartKey.indexOf("cus_") !== 0));
          State.activeProdId = liveProd.id;
          State.activeCartKey = liveKey;
          if (wasAlreadyTarget) {
            adjustCartItem(liveProd, 1);
          } else {
            render();
          }
        };

        var top = document.createElement("div");
        top.className = "pos-top-row";
        var title = document.createElement("div");
        title.className = "pos-name";
        title.textContent = p.name;
        top.appendChild(title);

        if (inCartPcs > 0) {
          var qBadge = document.createElement("span");
          qBadge.className = "pos-qty-badge";
          qBadge.textContent = inCartCsPs;
          top.appendChild(qBadge);
        }

        var mid = document.createElement("div");
        mid.className = "pos-mid-row";

        var rate = document.createElement("div");
        rate.className = "pos-rate";
        rate.textContent = fmt(u.rate);

        var unitBtn = document.createElement("button");
        unitBtn.type = "button";
        unitBtn.className = "unit-cycle-btn";
        unitBtn.innerHTML = '<span>' + escHtml(unitCode) + '</span>' + uiIcon("swap", "ui-ico-xs");
        unitBtn.onclick = function(ev) {
          ev.stopPropagation();
          var liveProd = State.products.find(function(x) { return x.id === p.id; }) || p;
          State.activeProdId = liveProd.id;
          var cur = liveProd.unit || "ctn";
          liveProd.unit = (cur === "ctn") ? "pc" : (cur === "pc" ? "doz" : "ctn");
          State.activeCartKey = getProductCartKey(liveProd);
          saveStorage();
          render();
        };

        var mainCol = document.createElement("div");
        mainCol.className = "pos-item-main";
        mainCol.appendChild(top);

        mid.appendChild(rate);
        mid.appendChild(unitBtn);
        card.appendChild(mainCol);
        card.appendChild(mid);
        posFrag.appendChild(card);
      });
      posGrid.appendChild(posFrag);
    }

    updateUniversalBar();

    var pillsWrap = document.getElementById("orderUnitPills");
    if (pillsWrap) {
      if (State.cart.length === 0) {
        pillsWrap.innerHTML = "";
      } else {
        var totalCs = 0, totalPs = 0, totalCus = 0;
        State.cart.forEach(function(c) {
          var isCus = String(c.key || "").indexOf("cus_") === 0;
          if (isCus) {
            totalCus = round4(totalCus + c.qty);
          } else {
            var pId = parseFloat(String(c.key || "").split("_")[0]);
            var prod = State.products.find(function(x) { return x.id === pId; });
            var pk = prod ? Math.max(1, prod.pack || 1) : 1;
            var pcs = getCartItemPieces(c, prod);
            totalCs += Math.floor(pcs / pk);
            totalPs += (pcs % pk);
          }
        });
        var pillParts = [];
        if (totalCs > 0 || totalPs > 0) pillParts.push('<span class="u-summary-pill">' + fmtSummaryCtnPc(totalCs, totalPs) + "</span>");
        if (totalCus > 0) pillParts.push('<span class="u-summary-pill">' + fmt0(totalCus) + " Cus</span>");
        pillsWrap.innerHTML = pillParts.join("");
      }
    }

    var rList = document.getElementById("receiptList");
    rList.innerHTML = "";
    if (State.cart.length === 0) {
      rList.innerHTML = '<div class="empty-state">Empty Cart</div>';
    } else {
      var cartFrag = document.createDocumentFragment();
      State.cart.forEach(function(item) {
        var row = document.createElement("div");
        var isRowActive = (State.activeCartKey === item.key);
        var isJustAdded = (_lastAnimatedCartKey && _lastAnimatedCartKey === item.key);
        row.className = "order-item-card" + (isRowActive ? " active-target" : "") + (isJustAdded ? " cart-row-new" : "");

        row.onclick = function() {
          State.activeCartKey = item.key;
          if (item.key && item.key.indexOf("_") !== -1 && item.key.indexOf("cus_") !== 0) {
            var parts = item.key.split("_");
            var pId = parseFloat(parts[0]);
            var matchedProd = State.products.find(function(x) { return x.id === pId; });
            if (matchedProd) State.activeProdId = matchedProd.id;
          }
          render();
        };

        var isCusItem = String(item.key || "").indexOf("cus_") === 0;
        var matchedP = !isCusItem ? State.products.find(function(x) { return String(x.id) === String(item.key || "").split("_")[0]; }) : null;
        var cleanTitle = isCusItem ? item.name : String(item.name).replace(/\s*\[(Ctn|Pc|Doz)\]$/i, "").trim();
        var unitBadgeTxt = isCusItem ? "CUS" : "CS.PS";
        var tagClass = isCusItem ? "is-cus" : "is-ctn";

        var tagBox = document.createElement("span");
        tagBox.className = "unit-tag-box " + tagClass;
        tagBox.textContent = unitBadgeTxt;

        var nameEl = document.createElement("div");
        nameEl.className = "li-name";
        nameEl.textContent = cleanTitle;

        var qtyPill = document.createElement("div");
        qtyPill.className = "li-qty-pill";
        if (isCusItem) {
          qtyPill.textContent = "×" + fmt0(item.qty);
        } else {
          var pk = matchedP ? Math.max(1, matchedP.pack || 1) : 1;
          var pcs = getCartItemPieces(item, matchedP);
          qtyPill.textContent = piecesToCtnPcInput(pcs, pk);
        }

        var right = document.createElement("div");
        right.className = "order-item-right";

        var tot = document.createElement("strong");
        tot.className = "li-tot";
        tot.textContent = fmt(item.total);

        var bRm = document.createElement("button");
        bRm.type = "button";
        bRm.className = "btn-li-remove";
        bRm.setAttribute("aria-label", "Remove item");
        bRm.innerHTML = uiIcon("x", "ui-ico-xs");
        bRm.onclick = function(ev) {
          ev.stopPropagation();
          requireConfirmation(this, "✕?", function() {
            State.cart = State.cart.filter(function(x) { return x.id !== item.id; });
            if (State.cart.length === 0) document.getElementById("editOrderId").value = "";
            saveDraftStorage();
            render();
          });
        };

        right.appendChild(tot);
        right.appendChild(bRm);
        row.appendChild(tagBox);
        row.appendChild(nameEl);
        row.appendChild(qtyPill);
        row.appendChild(right);
        cartFrag.appendChild(row);
      });
      rList.appendChild(cartFrag);
    }

    _lastAnimatedCartKey = null;
    var grandEl = document.getElementById("outGrand");
    var nextGrandStr = fmt(totals.grand);
    grandEl.textContent = nextGrandStr;
    if (_lastGrandStr && _lastGrandStr !== nextGrandStr) {
      triggerPulseClass(grandEl, "total-pop");
    }
    _lastGrandStr = nextGrandStr;
    updatePaymentDisplay();
  }

