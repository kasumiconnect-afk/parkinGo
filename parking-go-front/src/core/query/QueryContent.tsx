import type { ReactNode } from "react";
interface Props {
  label: string;
  loading: boolean;
  failed: boolean;
  available?: boolean;
  onRetry: () => void;
  children?: ReactNode;
}
export function QueryContent({
  label,
  loading,
  failed,
  available = false,
  onRetry,
  children,
}: Props) {
  if (loading)
    return (
      <div
        role="status"
        style={{ padding: 20, color: "var(--text-muted, #64748B)" }}
      >
        Cargando {label}…
      </div>
    );
  return (
    <>
      {failed && (
        <div
          role="alert"
          style={{
            padding: 16,
            margin: "12px 0",
            border: "1px solid #FECACA",
            borderRadius: 6,
            background: "#FEF2F2",
            color: "#991B1B",
            overflowWrap: "anywhere",
          }}
        >
          <p>
            No se pudo completar la consulta de {label}.{" "}
            {available
              ? "Se muestran los datos de la última consulta correcta."
              : "No se puede confirmar si hay registros."}
          </p>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            Reintentar {label}
          </button>
        </div>
      )}
      {(!failed || available) && children}
    </>
  );
}
