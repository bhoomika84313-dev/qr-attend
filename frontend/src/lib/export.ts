import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type Cell = string | number | null | undefined;

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: Cell): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(text)) text = "'" + text;
  if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
  return text;
}

export function downloadCsv(filename: string, rows: Cell[][]) {
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  save(new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" }), filename);
}

export interface PdfTable {
  heading?: string;
  head: string[];
  body: Cell[][];
}

export function downloadPdf(filename: string, title: string, info: string[], tables: PdfTable[]) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(title, 14, 18);
  doc.setFontSize(10);
  info.forEach((line, i) => doc.text(line, 14, 26 + i * 6));
  let y = 26 + info.length * 6 + 4;

  tables.forEach((table) => {
    if (table.heading) {
      doc.setFontSize(12);
      doc.text(table.heading, 14, y + 4);
      y += 8;
    }
    autoTable(doc, {
      head: [table.head],
      body: table.body.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))),
      startY: y,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [70, 143, 181] },
    });
    y = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY || y) + 12;
  });

  doc.save(filename);
}
