// PDF and Excel downloads with a "Payment Tracker" watermark and a dated stamp.
const PETROL = "#0f3d4c", VIOLET = "#6d28d9";

const stampDate = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")];
}

function curvedText(g, text, radius, middle, flip) {
  const widths = [...text].map((ch) => g.measureText(ch).width + 5);
  const total = widths.reduce((a, b) => a + b, 0) / radius;
  const dir = flip ? -1 : 1;
  let angle = middle - (dir * total) / 2;
  [...text].forEach((ch, i) => {
    const step = widths[i] / radius;
    angle += (dir * step) / 2;
    g.save();
    g.translate(radius * Math.cos(angle), radius * Math.sin(angle));
    g.rotate(angle + (dir * Math.PI) / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    angle += (dir * step) / 2;
  });
}

function stampImage() {
  const [c, g] = canvas(500, 500);
  g.translate(250, 250);
  g.rotate(-0.17);
  g.strokeStyle = g.fillStyle = VIOLET;
  for (const [r, w] of [[235, 12], [215, 3], [145, 4]]) {
    g.lineWidth = w;
    g.beginPath(); g.arc(0, 0, r, 0, 2 * Math.PI); g.stroke();
  }
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "bold 40px Arial";
  curvedText(g, "PAYMENT TRACKER", 180, -Math.PI / 2, false);
  curvedText(g, "★ DOWNLOADED ★", 180, Math.PI / 2, true);
  g.font = "bold 42px Arial";
  g.fillText(stampDate(), 0, 0);
  g.fillRect(-105, -42, 210, 5);
  g.fillRect(-105, 37, 210, 5);
  return c.toDataURL("image/png");
}

function totals(rows) {
  const cents = { in: 0, out: 0 };
  for (const p of rows) cents[p.direction] += Math.round(p.amount * 100);
  return [cents.in / 100, cents.out / 100, (cents.in - cents.out) / 100];
}

const amountText = (n) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const typeText = (p) => (p.direction === "in" ? "Money in" : "Money out");

// Watermark and page numbers on every page of a PDF.
function markPages(doc) {
  const width = doc.internal.pageSize.getWidth(), height = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.08 }));
    doc.setTextColor(PETROL); doc.setFont("helvetica", "bold"); doc.setFontSize(64);
    doc.text("Payment Tracker", width / 2 - 65, height - (width > height ? 40 : 72), { angle: 45 });
    doc.restoreGraphicsState();
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor("#64748b");
    doc.text(`Page ${i} of ${pages}`, width / 2, height - 7, { align: "center" });
  }
}

function makePdf(rows, currency) {
  const doc = new jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setFillColor(PETROL); doc.rect(0, 0, 210, 30, "F");
  doc.setTextColor("#ffffff"); doc.setFont("helvetica", "bold"); doc.setFontSize(22);
  doc.text("Payment Tracker", 14, 19);

  const [tin, tout, bal] = totals(rows);
  [["MONEY IN", tin, "#047857"], ["MONEY OUT", tout, "#dc2626"], ["BALANCE", bal, "#1e293b"]].forEach(([label, value, color], i) => {
    const x = 14 + i * 62;
    doc.setDrawColor("#e2e8f0"); doc.roundedRect(x, 37, 58, 18, 2, 2);
    doc.setFontSize(8); doc.setTextColor("#64748b"); doc.text(label, x + 4, 43);
    doc.setFontSize(13); doc.setTextColor(color); doc.text(`${currency} ${amountText(value)}`, x + 4, 51);
  });

  doc.autoTable({
    startY: 62,
    head: [["Date", "Type", "From / to", "Description", `Amount (${currency})`]],
    body: rows.map((p) => [p.paid_on, typeText(p), p.party, p.description, amountText(Number(p.amount))]),
    headStyles: { fillColor: PETROL },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 4: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14, bottom: 18 },
    didParseCell: (d) => {
      if (d.column.index === 4) {
        d.cell.styles.halign = "right";
        if (d.section === "body") d.cell.styles.textColor = rows[d.row.index].direction === "in" ? "#047857" : "#dc2626";
      }
    },
  });

  let y = doc.lastAutoTable.finalY + 10;
  if (y + 45 > 282) { doc.addPage(); y = 20; }
  doc.addImage(stampImage(), "PNG", 151, y, 45, 45);

  markPages(doc);
  return doc;
}

function watermark(book) {
  const [mark, g] = canvas(1100, 500);
  g.translate(550, 250); g.rotate(-0.35);
  g.globalAlpha = 0.09; g.fillStyle = PETROL;
  g.font = "bold 120px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("Payment Tracker", 0, 0);
  return book.addImage({ base64: mark.toDataURL(), extension: "png" });
}

async function makeExcel(rows, currency) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Payments", { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = [14, 14, 20, 38, 18].map((width) => ({ width }));
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

  sheet.mergeCells("A1:E1");
  Object.assign(sheet.getCell("A1"), { value: "Payment Tracker", fill: fill("FF0F3D4C"),
    font: { size: 22, bold: true, color: { argb: "FFFFFFFF" } }, alignment: { vertical: "middle", indent: 1 } });
  sheet.getRow(1).height = 42;

  const header = sheet.getRow(3);
  header.values = ["Date", "Type", "From / to", "Description", `Amount (${currency})`];
  header.eachCell((c) => { c.fill = fill("FF0F3D4C"); c.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
  for (const p of rows) {
    const row = sheet.addRow([p.paid_on, typeText(p), p.party, p.description, Number(p.amount)]);
    row.getCell(5).numFmt = "#,##0.00";
    row.getCell(5).font = { bold: true, color: { argb: p.direction === "in" ? "FF047857" : "FFDC2626" } };
  }
  sheet.addRow([]);
  ["Money in", "Money out", "Balance"].forEach((label, i) => {
    const row = sheet.addRow(["", "", "", label, totals(rows)[i]]);
    row.font = { bold: true };
    row.getCell(5).numFmt = "#,##0.00";
  });

  sheet.addImage(watermark(book), { tl: { col: 0.3, row: 3 }, ext: { width: 660, height: 300 } });
  sheet.addImage(book.addImage({ base64: stampImage(), extension: "png" }), { tl: { col: 3.6, row: sheet.rowCount + 1 }, ext: { width: 170, height: 170 } });
  return book.xlsx.writeBuffer();
}

// Change history. Each entry is { when, action, payment, changes: [] }.
const HISTORY_HEAD = ["Changed at", "Action", "Payment", "What changed"];
const actionColor = { added: "#047857", edited: "#5b21b6", deleted: "#b91c1c" };

function makeHistoryPdf(entries) {
  const doc = new jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
  doc.setFillColor(PETROL); doc.rect(0, 0, 297, 30, "F");
  doc.setTextColor("#ffffff"); doc.setFont("helvetica", "bold"); doc.setFontSize(22);
  doc.text("Payment Tracker", 14, 19);
  doc.setFontSize(12); doc.text("Change history (newest first)", 283, 19, { align: "right" });

  // The built-in PDF font has no arrow character.
  const plain = (text) => text.replaceAll("→", "to");
  doc.autoTable({
    startY: 38,
    head: [HISTORY_HEAD],
    body: entries.map((e) => [e.when, e.action, plain(e.payment), plain(e.changes.join("\n"))]),
    headStyles: { fillColor: PETROL },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 22, fontStyle: "bold" }, 2: { cellWidth: 110 } },
    rowPageBreak: "avoid",
    margin: { left: 14, right: 14, bottom: 18 },
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === 1) d.cell.styles.textColor = actionColor[entries[d.row.index].action];
    },
  });

  let y = doc.lastAutoTable.finalY + 8;
  if (y + 45 > 196) { doc.addPage(); y = 20; }
  doc.addImage(stampImage(), "PNG", 238, y, 45, 45);
  markPages(doc);
  return doc;
}

async function makeHistoryExcel(entries) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Change history", { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = [20, 12, 68, 46].map((width) => ({ width }));
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

  sheet.mergeCells("A1:D1");
  Object.assign(sheet.getCell("A1"), { value: "Payment Tracker: change history", fill: fill("FF0F3D4C"),
    font: { size: 20, bold: true, color: { argb: "FFFFFFFF" } }, alignment: { vertical: "middle", indent: 1 } });
  sheet.getRow(1).height = 42;

  const header = sheet.getRow(3);
  header.values = HISTORY_HEAD;
  header.eachCell((c) => { c.fill = fill("FF0F3D4C"); c.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
  for (const e of entries) {
    const row = sheet.addRow([e.when, e.action, e.payment, e.changes.join("\n")]);
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(2).font = { bold: true, color: { argb: "FF" + actionColor[e.action].slice(1) } };
  }

  sheet.addImage(watermark(book), { tl: { col: 1, row: 3 }, ext: { width: 660, height: 300 } });
  sheet.addImage(book.addImage({ base64: stampImage(), extension: "png" }), { tl: { col: 3.2, row: sheet.rowCount + 1 }, ext: { width: 170, height: 170 } });
  return book.xlsx.writeBuffer();
}