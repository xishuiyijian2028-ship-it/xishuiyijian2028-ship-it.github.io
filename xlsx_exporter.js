/* Lightweight Pure-JS OOXML (.xlsx) & UTF-8 BOM (.csv) Exporter
 * Zero external dependencies — generates valid multi-sheet Excel workbooks
 * with Navy header styling, numeric cells, freeze panes, and auto column widths.
 */
(function (global) {
  "use strict";

  const encoder = new TextEncoder();

  // Precompute CRC-32 table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function u16(v) {
    return [v & 0xff, (v >>> 8) & 0xff];
  }

  function u32(v) {
    return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  }

  function buildZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (method 0 = STORE, flags 0x0800 = UTF-8)
      const localHdr = new Uint8Array([
        0x50, 0x4b, 0x03, 0x04,
        ...u16(20),
        ...u16(0x0800),
        ...u16(0),
        ...u16(0), ...u16(0x5421),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(nameBytes.length),
        ...u16(0),
      ]);
      localParts.push(localHdr, nameBytes, dataBytes);

      // Central Directory Header
      const cdHdr = new Uint8Array([
        0x50, 0x4b, 0x01, 0x02,
        ...u16(20), ...u16(20),
        ...u16(0x0800),
        ...u16(0),
        ...u16(0), ...u16(0x5421),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(nameBytes.length),
        ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(0),
        ...u32(offset),
      ]);
      centralParts.push(cdHdr, nameBytes);

      offset += localHdr.length + nameBytes.length + size;
    }

    let cdSize = 0;
    centralParts.forEach((p) => { cdSize += p.length; });

    const eocd = new Uint8Array([
      0x50, 0x4b, 0x05, 0x06,
      ...u16(0), ...u16(0),
      ...u16(entries.length), ...u16(entries.length),
      ...u32(cdSize),
      ...u32(offset),
      ...u16(0),
    ]);

    const totalLen = offset + cdSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  function xmlEsc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetter(n) {
    let s = "";
    let x = n;
    while (x > 0) {
      const rem = (x - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      x = Math.floor((x - 1) / 26);
    }
    return s;
  }

  function sanitizeSheetName(name, idx) {
    const cleaned = String(name || `Sheet${idx}`)
      .replace(/[\\/*?:[\]]/g, "_")
      .trim()
      .slice(0, 31);
    return cleaned || `Sheet${idx}`;
  }

  /**
   * sheet: {
   *   name: string,
   *   rows: Array<Array<string|number|null>>,
   *   headerRowIndices?: Set<number> | number[],   // 0-based row indices styled as Navy headers
   *   sectionRowIndices?: Set<number> | number[],  // 0-based row indices styled as soft blue section headers
   *   highlightRowIndices?: Set<number> | number[],// 0-based row indices highlighted (e.g. 2026)
   *   colWidths?: number[],
   *   freezeRow?: number
   * }
   */
  function buildSheetXml(sheet) {
    const hdrSet = new Set(sheet.headerRowIndices || [0]);
    const secSet = new Set(sheet.sectionRowIndices || []);
    const hiSet = new Set(sheet.highlightRowIndices || []);
    const rows = sheet.rows || [];

    // Estimate column widths if not provided
    let widths = sheet.colWidths;
    if (!widths || !widths.length) {
      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      widths = new Array(maxCols).fill(11);
      rows.forEach((r) => {
        r.forEach((cell, ci) => {
          if (cell === null || cell === undefined) return;
          const s = String(cell);
          // Approximate display width (CJK chars count as ~1.8)
          let w = 0;
          for (let k = 0; k < s.length; k++) {
            w += s.charCodeAt(k) > 255 ? 1.9 : 1.05;
          }
          if (w + 3 > widths[ci]) widths[ci] = Math.min(44, Math.ceil(w + 3));
        });
      });
    }

    const colsXml = widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";

    const sheetViews = sheet.freezeRow
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRow}" topLeftCell="A${sheet.freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

    const rowXmls = [];
    for (let ri = 0; ri < rows.length; ri++) {
      const r = rows[ri];
      const rNum = ri + 1;
      const isHdr = hdrSet.has(ri);
      const isSec = secSet.has(ri);
      const isHi = hiSet.has(ri);
      const cells = [];
      for (let ci = 0; ci < r.length; ci++) {
        const val = r[ci];
        if (val === null || val === undefined || val === "") continue;
        const ref = `${colLetter(ci + 1)}${rNum}`;
        const styleId = isHdr ? 1 : isSec ? 2 : isHi ? 3 : 0;
        if (typeof val === "number" && isFinite(val)) {
          cells.push(`<c r="${ref}" s="${styleId}"><v>${val}</v></c>`);
        } else {
          cells.push(`<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${xmlEsc(val)}</t></is></c>`);
        }
      }
      const ht = isHdr ? ' ht="22" customHeight="1"' : isSec ? ' ht="21" customHeight="1"' : "";
      rowXmls.push(`<row r="${rNum}"${ht}>${cells.join("")}</row>`);
    }

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViews}
  ${colsXml}
  <sheetData>${rowXmls.join("")}</sheetData>
</worksheet>`;
  }

  function buildStylesXml() {
    // s=0: normal, s=1: Navy header bold white, s=2: Section soft blue bold, s=3: Highlight 2026 soft blue bold
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F2942"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F2942"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2EBF4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  function exportXlsx(sheets, filename) {
    const safeSheets = sheets.map((s, idx) => ({
      ...s,
      safeName: sanitizeSheetName(s.name, idx + 1),
    }));

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${safeSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets.map((s, i) => `<sheet name="${xmlEsc(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}
  </sheets>
</workbook>`;

    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const entries = [
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "xl/workbook.xml", data: wbXml },
      { name: "xl/_rels/workbook.xml.rels", data: wbRels },
      { name: "xl/styles.xml", data: buildStylesXml() },
    ];
    safeSheets.forEach((s, i) => {
      entries.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: buildSheetXml(s) });
    });

    const zipBytes = buildZip(entries);
    const blob = new Blob([zipBytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    downloadBlob(blob, filename || "export.xlsx");
  }

  function exportCsv(rows, filename) {
    const csvLines = rows.map((r) =>
      r
        .map((cell) => {
          if (cell === null || cell === undefined) return "";
          const s = String(cell);
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(",")
    );
    const blob = new Blob(["\ufeff" + csvLines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    downloadBlob(blob, filename || "export.csv");
  }

  global.XlsxExporter = { exportXlsx, exportCsv };
})(window);
