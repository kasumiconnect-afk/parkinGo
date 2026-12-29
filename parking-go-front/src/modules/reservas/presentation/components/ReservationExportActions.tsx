import type { ExportDocument } from "../../domain/ReservationExport";
import { exportReservationDocument } from "../../application/exportReservationDocument";
import { showToast } from "../../../../core/utils/toastr";
export function ReservationExportActions({
  createDocument,
  label,
  disabled = false,
}: {
  createDocument: () => ExportDocument;
  label: string;
  disabled?: boolean;
}) {
  const run = (kind: "csv" | "print"): void => {
    try {
      exportReservationDocument(createDocument(), kind);
      if (kind === "csv")
        showToast.info(
          "Se solicitó la descarga CSV al navegador.",
          "Exportación",
        );
    } catch {
      showToast.error(
        "No se pudo generar el documento. Para imprimir, permite las ventanas emergentes de este sitio e intenta nuevamente.",
        "Exportación",
      );
    }
  };
  return (
    <div
      style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "12px 0" }}
    >
      <button
        type="button"
        className="btn btn-secondary"
        disabled={disabled}
        onClick={() => run("csv")}
      >
        Descargar CSV de {label}
      </button>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={disabled}
        onClick={() => run("print")}
      >
        Vista imprimible de {label}
      </button>
    </div>
  );
}
