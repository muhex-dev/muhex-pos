  function scrollReorderedRowIntoView(prodId) {
    setTimeout(function() {
      var row = document.querySelector('#catalogList [data-reorder-id="' + prodId + '"]');
      if (row && row.scrollIntoView) {
        row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }, 10);
  }

  function moveProductToTarget(draggedId, targetId) {
    if (draggedId === targetId) return;
    var fromIdx = -1, toIdx = -1;
    State.products.forEach(function(p, i) {
      if (p.id === draggedId) fromIdx = i;
      if (p.id === targetId) toIdx = i;
    });
    if (fromIdx === -1 || toIdx === -1) return;
    var moved = State.products.splice(fromIdx, 1)[0];
    State.products.splice(toIdx, 0, moved);
    saveStorage();
    render();
  }

  function startAutoScrollLoop(containerEl, speed) {
    containerEl._autoScrollSpeed = speed;
    if (containerEl._autoScrollRaf) return;
    var outerView = containerEl.closest(".view");
    var tick = function() {
      var sp = containerEl._autoScrollSpeed || 0;
      if (!sp) {
        containerEl._autoScrollRaf = null;
        return;
      }
      var prevTop = containerEl.scrollTop;
      containerEl.scrollTop += sp;
      if (outerView && containerEl.scrollTop === prevTop) {
        outerView.scrollTop += sp;
      }
      containerEl._autoScrollRaf = requestAnimationFrame(tick);
    };
    containerEl._autoScrollRaf = requestAnimationFrame(tick);
  }

  function stopAutoScrollLoop(containerEl) {
    containerEl._autoScrollSpeed = 0;
    if (containerEl._autoScrollRaf) {
      cancelAnimationFrame(containerEl._autoScrollRaf);
      containerEl._autoScrollRaf = null;
    }
  }

  function computeEdgeScrollSpeed(containerEl, clientY) {
    var rect = containerEl.getBoundingClientRect();
    var zone = 56;
    if (clientY < rect.top + zone) {
      var ratioUp = Math.min(1, Math.max(0.25, (rect.top + zone - clientY) / zone));
      return -Math.round(4 + ratioUp * 12);
    }
    if (clientY > rect.bottom - zone) {
      var ratioDown = Math.min(1, Math.max(0.25, (clientY - (rect.bottom - zone)) / zone));
      return Math.round(4 + ratioDown * 12);
    }
    return 0;
  }

  function attachReorderHandlers(rowEl, handleEl, prodId, containerEl, itemSelector) {
    rowEl.setAttribute("data-reorder-id", String(prodId));
    handleEl.addEventListener("mousedown", function() {
      rowEl.setAttribute("draggable", "true");
    });
    handleEl.addEventListener("mouseup", function() {
      rowEl.removeAttribute("draggable");
    });
    rowEl.addEventListener("dragstart", function(e) {
      rowEl.classList.add("reorder-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", String(prodId)); } catch (err) {}
      }
      containerEl._dragProdId = prodId;
    });
    rowEl.addEventListener("dragend", function() {
      stopAutoScrollLoop(containerEl);
      rowEl.removeAttribute("draggable");
      rowEl.classList.remove("reorder-dragging");
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.remove("reorder-drop-target");
      });
      containerEl._dragProdId = null;
    });
    rowEl.addEventListener("dragover", function(e) {
      if (!containerEl._dragProdId) return;
      e.preventDefault();
      var speed = computeEdgeScrollSpeed(containerEl, e.clientY);
      if (speed !== 0) startAutoScrollLoop(containerEl, speed);
      else stopAutoScrollLoop(containerEl);
      if (containerEl._dragProdId !== prodId) rowEl.classList.add("reorder-drop-target");
    });
    rowEl.addEventListener("dragleave", function() {
      rowEl.classList.remove("reorder-drop-target");
    });
    rowEl.addEventListener("drop", function(e) {
      e.preventDefault();
      stopAutoScrollLoop(containerEl);
      rowEl.classList.remove("reorder-drop-target");
      var draggedId = containerEl._dragProdId;
      containerEl._dragProdId = null;
      if (draggedId && draggedId !== prodId) {
        moveProductToTarget(draggedId, prodId);
        scrollReorderedRowIntoView(draggedId);
      }
    });

    // Touch drag support with continuous simultaneous auto-scroll
    handleEl.addEventListener("touchstart", function(e) {
      if (!e.touches || e.touches.length !== 1) return;
      containerEl._touchDragId = prodId;
      rowEl.classList.add("reorder-dragging");
    }, { passive: true });

    handleEl.addEventListener("touchmove", function(e) {
      if (!containerEl._touchDragId || !e.touches || e.touches.length !== 1) return;
      e.preventDefault();
      var touch = e.touches[0];
      var speed = computeEdgeScrollSpeed(containerEl, touch.clientY);
      if (speed !== 0) startAutoScrollLoop(containerEl, speed);
      else stopAutoScrollLoop(containerEl);
      var targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
      var overCard = targetEl ? targetEl.closest(itemSelector) : null;
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.toggle("reorder-drop-target", el === overCard && Number(el.getAttribute("data-reorder-id")) !== prodId);
      });
      containerEl._touchOverCard = overCard;
    }, { passive: false });

    handleEl.addEventListener("touchend", function() {
      stopAutoScrollLoop(containerEl);
      var draggedId = containerEl._touchDragId;
      var overCard = containerEl._touchOverCard;
      containerEl._touchDragId = null;
      containerEl._touchOverCard = null;
      rowEl.classList.remove("reorder-dragging");
      containerEl.querySelectorAll(itemSelector).forEach(function(el) {
        el.classList.remove("reorder-drop-target");
      });
      if (draggedId && overCard) {
        var targetId = Number(overCard.getAttribute("data-reorder-id"));
        if (targetId && targetId !== draggedId) {
          moveProductToTarget(draggedId, targetId);
          scrollReorderedRowIntoView(draggedId);
        }
      }
    });

    handleEl.addEventListener("touchcancel", function() {
      stopAutoScrollLoop(containerEl);
      containerEl._touchDragId = null;
      containerEl._touchOverCard = null;
      rowEl.classList.remove("reorder-dragging");
    });
  }

