import type { ExportDocument } from "../domain/ReservationExport";
import {
  downloadReservationDocument,
  previewReservationDocument,
} from "../infrastructure/BrowserReservationExport";
export function exportReservationDocument(
  doc: ExportDocument,
  kind: "csv" | "print",
): void {
  if (kind === "csv") downloadReservationDocument(doc);
  else previewReservationDocument(doc);
}
