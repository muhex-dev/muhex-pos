  /* ==========================================================================
     9. EVENT LISTENERS & INITIALIZATION
     ========================================================================== */
  function escXml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  // Pure offline zero-dependency ZIP (Store + CRC32) builder for native .xlsx OOXML files
  var _crc32Table = null;
  function crc32Bytes(bytes) {
    if (!_crc32Table) {
      _crc32Table = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        _crc32Table[n] = c >>> 0;
      }
    }
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) crc = _crc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var cp = str.charCodeAt(i);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
      else if (cp < 0xd800 || cp >= 0xe000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      else {
        i++;
        cp = 0x10000 + (((cp & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function buildZipStore(entries) {
    var localParts = [];
    var centralParts = [];
    var offset = 0;
    for (var i = 0; i < entries.length; i++) {
      var nameBytes = utf8ToBytes(entries[i].name);
      var dataBytes = utf8ToBytes(entries[i].data);
      var crc = crc32Bytes(dataBytes);
      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      localParts.push(local, dataBytes);

      var central = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);
      offset += local.length + dataBytes.length;
    }
    var centralSize = 0;
    for (var cIdx = 0; cIdx < centralParts.length; cIdx++) centralSize += centralParts[cIdx].length;
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var totalLen = offset + centralSize + eocd.length;
    var result = new Uint8Array(totalLen);
    var pos = 0;
    for (var pIdx = 0; pIdx < localParts.length; pIdx++) { result.set(localParts[pIdx], pos); pos += localParts[pIdx].length; }
    for (var cpIdx = 0; cpIdx < centralParts.length; cpIdx++) { result.set(centralParts[cpIdx], pos); pos += centralParts[cpIdx].length; }
    result.set(eocd, pos);
    return result;
  }

  function xlsxColLetter(idx) {
    var s = "";
    var n = idx + 1;
    while (n > 0) {
      var r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function xlsxStrCell(colIdx, rowNum, val, styleId) {
    var ref = xlsxColLetter(colIdx) + rowNum;
    return '<c r="' + ref + '" s="' + styleId + '" t="inlineStr"><is><t>' + escXml(val) + '</t></is></c>';
  }

  function xlsxNumCell(colIdx, rowNum, numVal, styleId, formula) {
    var ref = xlsxColLetter(colIdx) + rowNum;
    var fXml = formula ? ('<f>' + escXml(formula) + '</f>') : '';
    return '<c r="' + ref + '" s="' + styleId + '">' + fXml + '<v>' + numVal + '</v></c>';
  }

  function xlsxEmptyCell(colIdx, rowNum, styleId) {
    return '<c r="' + xlsxColLetter(colIdx) + rowNum + '" s="' + styleId + '"/>';
  }

  function buildStockExcelXlsx(stockDate) {
    var storeName = (State.settings && State.settings.storeName) ? State.settings.storeName : "Muhex POS";
    var curr = (State.settings && State.settings.currency) ? State.settings.currency : "ETB";
    var repSuffix = (State.settings && State.settings.repName) ? ("  |  Salesperson: " + State.settings.repName) : "";
    var prevDateKey = findPreviousStockDateKey(stockDate);
    var posData = computePosSoldForStockDate(stockDate);
    var posPieces = posData.pieces;
    var posValues = posData.values;
    var ledger = computeLedgerMetrics(stockDate);
    var visibleProds = State.products.filter(function(p) { return !p.hidden; });

    // Style indices in xl/styles.xml:
    // 0=Default, 1=Title, 2=Subtitle, 3=Header, 4=Cell, 5=AltCell,
    // 6=NumCenter, 7=AltNumCenter, 8=CurRight, 9=AltCurRight,
    // 10=OK, 11=Short, 12=Extra, 13=Warn, 14=Muted, 15=Total, 16=TotalCur
    var sheet1Rows = [];
    sheet1Rows.push('<row r="1" ht="24" customHeight="1">' + xlsxStrCell(0, 1, storeName + " — Daily Stock Reconciliation Report", 1) + '</row>');
    sheet1Rows.push('<row r="2" ht="18" customHeight="1">' + xlsxStrCell(0, 2, "Date: " + formatDateKeyLabel(stockDate) + " (" + stockDate + ")  |  Currency: " + curr + "  |  Units: cs.ps (Cartons.Pieces)" + repSuffix, 2) + '</row>');
    sheet1Rows.push('<row r="3" ht="8" customHeight="1"/>');

    var headers = [
      "#", "Product", "Category", "Pack", "Y. Return", "T. Issue", "Beginning",
      "T. Return", "Stock Sold", "POS Sold", "Diff (cs.ps)",
      "Stock Sold (" + curr + ")", "POS Sold (" + curr + ")", "Diff (" + curr + ")", "Status"
    ];
    sheet1Rows.push(
      '<row r="4" ht="26" customHeight="1">'
      + headers.map(function(h, ci) { return xlsxStrCell(ci, 4, h, 3); }).join("")
      + '</row>'
    );

    var activeCount = 0, matchedCount = 0, shortCount = 0, extraCount = 0;
    var sumExpVal = 0, sumPosVal = 0, sumDiffVal = 0;

    visibleProds.forEach(function(p, idx) {
      var rNum = 5 + idx;
      var pk = Math.max(1, p.pack || 1);
      var pcRate = getPiecePrice(p);
      var e = getEffectiveStockEntry(stockDate, p, prevDateKey);
      var hasTR = (e.tRet !== undefined && e.tRet !== null && String(e.tRet).trim() !== "");
      var yPcs = parseCtnPcToPieces(e.yRet, pk);
      var iPcs = parseCtnPcToPieces(e.tIss, pk);
      var rPcs = hasTR ? parseCtnPcToPieces(e.tRet, pk) : 0;
      var begPcs = yPcs + iPcs;
      var pPcs = posPieces[p.id] || 0;
      var isActive = (begPcs > 0 || (hasTR && rPcs > 0) || pPcs > 0);
      var soldPcs = hasTR ? (begPcs - rPcs) : 0;
      var diffPcs = hasTR ? (pPcs - soldPcs) : 0;
      var isValidCount = hasTR && soldPcs >= 0;
      var expVal = isValidCount ? round2(soldPcs * pcRate) : 0;
      var posVal = round2(posValues[p.id] !== undefined ? posValues[p.id] : (pPcs * pcRate));
      var diffVal = isValidCount ? round2(posVal - expVal) : 0;

      sumExpVal = round2(sumExpVal + expVal);
      sumPosVal = round2(sumPosVal + posVal);
      sumDiffVal = round2(sumDiffVal + diffVal);

      if (isActive) activeCount++;
      var statusTxt = "Idle";
      var statusStyle = 14;
      if (!hasTR && isActive) { statusTxt = "Pending"; statusStyle = 13; }
      else if (hasTR && soldPcs < 0) { statusTxt = "Check T.Iss"; statusStyle = 13; }
      else if (hasTR && diffPcs < 0) { statusTxt = "Short"; statusStyle = 11; shortCount++; }
      else if (hasTR && diffPcs > 0) { statusTxt = "Extra"; statusStyle = 12; extraCount++; }
      else if (isActive) { statusTxt = "OK"; statusStyle = 10; matchedCount++; }

      var rowStyle = (idx % 2 === 1) ? 5 : 4;
      var numStyle = (idx % 2 === 1) ? 7 : 6;
      var curStyle = (idx % 2 === 1) ? 9 : 8;

      var tRetCell = hasTR ? xlsxStrCell(7, rNum, piecesToCtnPcInput(rPcs, pk), numStyle) : xlsxEmptyCell(7, rNum, numStyle);
      var stockSoldTxt = hasTR ? (soldPcs < 0 ? ("-" + piecesToCtnPcInput(Math.abs(soldPcs), pk)) : piecesToCtnPcInput(soldPcs, pk)) : "—";
      var diffQtyTxt = !hasTR ? (isActive ? "Pending" : "0") : (soldPcs < 0 ? "Check T.Iss" : (diffPcs === 0 ? "0" : formatPiecesBadge(diffPcs, pk)));
      var diffCurCell = isValidCount
        ? xlsxNumCell(13, rNum, diffVal.toFixed(2), curStyle, "M" + rNum + "-L" + rNum)
        : xlsxNumCell(13, rNum, "0.00", curStyle);

      sheet1Rows.push(
        '<row r="' + rNum + '" ht="21" customHeight="1">'
        + xlsxNumCell(0, rNum, idx + 1, numStyle)
        + xlsxStrCell(1, rNum, p.name, rowStyle)
        + xlsxStrCell(2, rNum, getProductCategory(p) || "-", rowStyle)
        + xlsxNumCell(3, rNum, pk, numStyle)
        + xlsxStrCell(4, rNum, piecesToCtnPcInput(yPcs, pk), numStyle)
        + xlsxStrCell(5, rNum, piecesToCtnPcInput(iPcs, pk), numStyle)
        + xlsxStrCell(6, rNum, piecesToCtnPcInput(begPcs, pk), numStyle)
        + tRetCell
        + xlsxStrCell(8, rNum, stockSoldTxt, numStyle)
        + xlsxStrCell(9, rNum, piecesToCtnPcInput(pPcs, pk), numStyle)
        + xlsxStrCell(10, rNum, diffQtyTxt, statusStyle)
        + xlsxNumCell(11, rNum, expVal.toFixed(2), curStyle)
        + xlsxNumCell(12, rNum, posVal.toFixed(2), curStyle)
        + diffCurCell
        + xlsxStrCell(14, rNum, statusTxt, statusStyle)
        + '</row>'
      );
    });

    var merges1 = ['<mergeCell ref="A1:O1"/>', '<mergeCell ref="A2:O2"/>'];
    if (visibleProds.length > 0) {
      var totRow = 5 + visibleProds.length;
      var lastDataRow = totRow - 1;
      merges1.push('<mergeCell ref="A' + totRow + ':K' + totRow + '"/>');
      var totCells = [xlsxStrCell(0, totRow, "TOTALS (" + visibleProds.length + " SKUs)", 15)];
      for (var mc = 1; mc <= 10; mc++) totCells.push(xlsxEmptyCell(mc, totRow, 15));
      totCells.push(xlsxNumCell(11, totRow, sumExpVal.toFixed(2), 16, "SUM(L5:L" + lastDataRow + ")"));
      totCells.push(xlsxNumCell(12, totRow, sumPosVal.toFixed(2), 16, "SUM(M5:M" + lastDataRow + ")"));
      totCells.push(xlsxNumCell(13, totRow, sumDiffVal.toFixed(2), 16, "SUM(N5:N" + lastDataRow + ")"));
      totCells.push(xlsxStrCell(14, totRow, shortCount > 0 ? (shortCount + " Short") : "Balanced", 15));
      sheet1Rows.push('<row r="' + totRow + '" ht="24" customHeight="1">' + totCells.join("") + '</row>');
    }

    var colWidths1 = [6, 28, 15, 8, 12, 12, 12, 12, 12, 12, 13, 15, 15, 14, 13];
    var cols1Xml = '<cols>' + colWidths1.map(function(w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join("") + '</cols>';

    var sheet1Xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      + cols1Xml
      + '<sheetData>' + sheet1Rows.join("") + '</sheetData>'
      + '<mergeCells count="' + merges1.length + '">' + merges1.join("") + '</mergeCells>'
      + '</worksheet>';

    var sheet2Rows = [
      '<row r="1" ht="24" customHeight="1">' + xlsxStrCell(0, 1, storeName + " — Day Summary", 1) + '</row>',
      '<row r="2" ht="18" customHeight="1">' + xlsxStrCell(0, 2, "Date: " + formatDateKeyLabel(stockDate) + " (" + stockDate + ")" + repSuffix, 2) + '</row>',
      '<row r="3" ht="8" customHeight="1"/>',
      '<row r="4" ht="24" customHeight="1">' + xlsxStrCell(0, 4, "Metric", 3) + xlsxStrCell(1, 4, "Value", 3) + '</row>',
      '<row r="5" ht="21" customHeight="1">' + xlsxStrCell(0, 5, "Active SKUs / Total SKUs", 4) + xlsxStrCell(1, 5, activeCount + " / " + visibleProds.length, 6) + '</row>',
      '<row r="6" ht="21" customHeight="1">' + xlsxStrCell(0, 6, "Matched SKUs", 5) + xlsxNumCell(1, 6, matchedCount, 10) + '</row>',
      '<row r="7" ht="21" customHeight="1">' + xlsxStrCell(0, 7, "Short SKUs", 4) + xlsxNumCell(1, 7, shortCount, shortCount > 0 ? 11 : 6) + '</row>',
      '<row r="8" ht="21" customHeight="1">' + xlsxStrCell(0, 8, "Extra SKUs", 5) + xlsxNumCell(1, 8, extraCount, extraCount > 0 ? 12 : 7) + '</row>',
      '<row r="9" ht="21" customHeight="1">' + xlsxStrCell(0, 9, "Total Revenue (" + curr + ")", 4) + xlsxNumCell(1, 9, ledger.dayRev.toFixed(2), 8) + '</row>',
      '<row r="10" ht="21" customHeight="1">' + xlsxStrCell(0, 10, "Cash Collected (" + curr + ")", 5) + xlsxNumCell(1, 10, ledger.dayCash.toFixed(2), 9) + '</row>',
      '<row r="11" ht="21" customHeight="1">' + xlsxStrCell(0, 11, "Bank Transfers (" + curr + ")", 4) + xlsxNumCell(1, 11, ledger.dayBank.toFixed(2), 8) + '</row>',
      '<row r="12" ht="21" customHeight="1">' + xlsxStrCell(0, 12, "Credit / Debt (" + curr + ")", 5) + xlsxNumCell(1, 12, ledger.dayCredit.toFixed(2), 9) + '</row>',
      '<row r="13" ht="21" customHeight="1">' + xlsxStrCell(0, 13, "Expenses (" + curr + ")", 4) + xlsxNumCell(1, 13, ledger.dayExp.toFixed(2), 8) + '</row>',
      '<row r="14" ht="23" customHeight="1">' + xlsxStrCell(0, 14, "Net Cash (" + curr + ")", 15) + xlsxNumCell(1, 14, round2(ledger.dayCash - ledger.dayExp).toFixed(2), 16) + '</row>'
    ];
    var sheet2Xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="18" customWidth="1"/></cols>'
      + '<sheetData>' + sheet2Rows.join("") + '</sheetData>'
      + '<mergeCells count="2"><mergeCell ref="A1:B1"/><mergeCell ref="A2:B2"/></mergeCells>'
      + '</worksheet>';

    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>'
      + '<fonts count="9">'
      + '<font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="14"/><color rgb="FF0F172A"/><name val="Calibri"/></font>'
      + '<font><sz val="10"/><color rgb="FF475569"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FF047857"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FFBE123C"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FF0369A1"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FFB45309"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>'
      + '</fonts>'
      + '<fills count="9">'
      + '<fill><patternFill patternType="none"/></fill>'
      + '<fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FF0052CC"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF1F2"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFF0F9FF"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/></patternFill></fill>'
      + '</fills>'
      + '<borders count="4">'
      + '<border><left/><right/><top/><bottom/><diagonal/></border>'
      + '<border><left/><right/><top/><bottom style="medium"><color rgb="FF003D99"/></bottom><diagonal/></border>'
      + '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border>'
      + '<border><left/><right/><top style="medium"><color rgb="FF0F172A"/></top><bottom/><diagonal/></border>'
      + '</borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="17">'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="0" fillId="3" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="0" fillId="3" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="164" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
      + '<xf numFmtId="164" fontId="0" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="4" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="5" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="6" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="7" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      + '<xf numFmtId="0" fontId="8" fillId="8" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'
      + '<xf numFmtId="164" fontId="8" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
      + '</cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';

    var contentTypesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + '</Types>';

    var rootRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>';

    var workbookXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<sheets>'
      + '<sheet name="Stock Report" sheetId="1" r:id="rId1"/>'
      + '<sheet name="Day Summary" sheetId="2" r:id="rId2"/>'
      + '</sheets>'
      + '</workbook>';

    var wbRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
      + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      + '</Relationships>';

    return {
      bytes: buildZipStore([
        { name: "[Content_Types].xml", data: contentTypesXml },
        { name: "_rels/.rels", data: rootRelsXml },
        { name: "xl/workbook.xml", data: workbookXml },
        { name: "xl/_rels/workbook.xml.rels", data: wbRelsXml },
        { name: "xl/styles.xml", data: stylesXml },
        { name: "xl/worksheets/sheet1.xml", data: sheet1Xml },
        { name: "xl/worksheets/sheet2.xml", data: sheet2Xml }
      ]),
      sheet1Xml: sheet1Xml,
      sheet2Xml: sheet2Xml
    };
  }

  function buildStockCsvFallback(stockDate) {
    var curr = (State.settings && State.settings.currency) ? State.settings.currency : "ETB";
    var prevDateKey = findPreviousStockDateKey(stockDate);
    var posData = computePosSoldForStockDate(stockDate);
    var visibleProds = State.products.filter(function(p) { return !p.hidden; });
    var escCsv = function(v) {
      var s = String(v === undefined || v === null ? "" : v);
      if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var lines = [[
      "#", "Product", "Category", "Pack", "Y. Return", "T. Issue", "Beginning",
      "T. Return", "Stock Sold", "POS Sold", "Stock Sold (" + curr + ")", "POS Sold (" + curr + ")", "Diff (" + curr + ")", "Status"
    ].map(escCsv).join(",")];
    visibleProds.forEach(function(p, idx) {
      var pk = Math.max(1, p.pack || 1);
      var pcRate = getPiecePrice(p);
      var e = getEffectiveStockEntry(stockDate, p, prevDateKey);
      var hasTR = (e.tRet !== undefined && e.tRet !== null && String(e.tRet).trim() !== "");
      var yPcs = parseCtnPcToPieces(e.yRet, pk);
      var iPcs = parseCtnPcToPieces(e.tIss, pk);
      var rPcs = hasTR ? parseCtnPcToPieces(e.tRet, pk) : 0;
      var begPcs = yPcs + iPcs;
      var pPcs = posData.pieces[p.id] || 0;
      var soldPcs = hasTR ? (begPcs - rPcs) : 0;
      var isValidCount = hasTR && soldPcs >= 0;
      var expVal = isValidCount ? round2(soldPcs * pcRate) : 0;
      var posVal = round2(posData.values[p.id] !== undefined ? posData.values[p.id] : (pPcs * pcRate));
      var diffVal = isValidCount ? round2(posVal - expVal) : 0;
      var status = !hasTR ? (begPcs > 0 || pPcs > 0 ? "Pending" : "Idle") : (soldPcs < 0 ? "Check T.Iss" : (pPcs < soldPcs ? "Short" : (pPcs > soldPcs ? "Extra" : "OK")));
      var stockSoldTxt = hasTR ? (soldPcs < 0 ? ("-" + piecesToCtnPcInput(Math.abs(soldPcs), pk)) : piecesToCtnPcInput(soldPcs, pk)) : "";
      lines.push([
        idx + 1, p.name, getProductCategory(p) || "-", pk,
        piecesToCtnPcInput(yPcs, pk), piecesToCtnPcInput(iPcs, pk), piecesToCtnPcInput(begPcs, pk),
        hasTR ? piecesToCtnPcInput(rPcs, pk) : "", stockSoldTxt,
        piecesToCtnPcInput(pPcs, pk), expVal.toFixed(2), posVal.toFixed(2), diffVal.toFixed(2), status
      ].map(escCsv).join(","));
    });
    return "\uFEFF" + lines.join("\r\n");
  }


