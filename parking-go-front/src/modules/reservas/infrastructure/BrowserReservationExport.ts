import { documentCsv, type ExportDocument } from "../domain/ReservationExport";
export function downloadReservationDocument(doc: ExportDocument): void {
  const url = URL.createObjectURL(
    new Blob([documentCsv(doc)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = doc.filename + ".csv";
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
export function previewReservationDocument(doc: ExportDocument): void {
  const popup = window.open("", "_blank");
  if (!popup)
    throw new Error(
      "No se pudo abrir la vista imprimible. Permite las ventanas emergentes para este sitio.",
    );
  popup.opener = null;
  const page = popup.document;
  page.title = doc.title;
  page.documentElement.lang = "es";
  page.body.replaceChildren();
  const style = page.createElement("style");
  style.textContent =
    "body{font:13px Arial,sans-serif;color:#183528;margin:24px}h1{font-size:22px;color:#063d25}p,td{overflow-wrap:anywhere;white-space:pre-wrap}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #cbd5ce;padding:6px;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}th{background:#eef5ee}thead{display:table-header-group}button{padding:10px;margin:0 10px 16px 0;cursor:pointer}@page{size:A4 landscape;margin:12mm}@media print{button{display:none}body{margin:0;font-size:9px}h1{font-size:18px}}";
  page.head.append(style);
  const append = (
    tag: string,
    text: string,
    parent: HTMLElement = page.body,
  ): HTMLElement => {
    const node = page.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  append("h1", doc.title);
  const print = append("button", "Imprimir o guardar como PDF");
  print.addEventListener("click", () => popup.print());
  for (const line of doc.metadata) append("p", line);
  const table = append("table", "");
  const head = append("thead", "", table),
    header = append("tr", "", head);
  for (const label of doc.headers) {
    const th = append("th", label, header);
    th.setAttribute("scope", "col");
  }
  const body = append("tbody", "", table);
  for (const row of doc.rows) {
    const tr = append("tr", "", body);
    for (const value of row) append("td", value, tr);
  }
  if (!doc.rows.length) append("p", "Sin reservas coincidentes.");
  for (const line of doc.notes) append("p", line);
  popup.focus();
}
