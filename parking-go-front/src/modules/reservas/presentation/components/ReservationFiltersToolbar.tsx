import { useId } from "react";
import type { ChangeEvent } from "react";
import type {
  ReservationFilterChange,
  ReservationFilters,
} from "../../domain/ReservationFilters";
import "./ReservationFiltersToolbar.css";
interface Option<T extends string> {
  value: T;
  label: string;
}
function selected<T extends string>(
  value: string,
  options: readonly Option<T>[],
  fallback: T,
): T {
  return options.find((option) => option.value === value)?.value ?? fallback;
}
const modalities: Option<ReservationFilters["modality"]>[] = [
  { value: "ALL", label: "Todas las modalidades" },
  { value: "HORA", label: "Por hora" },
  { value: "DIA", label: "Por día" },
  { value: "MES", label: "Mes (registros existentes)" },
];
const statuses: Option<ReservationFilters["status"]>[] = [
  { value: "ALL", label: "Todos los estados" },
  { value: "PENDIENTE_PAGO", label: "Pendiente de pago" },
  { value: "CONFIRMADA", label: "Confirmada" },
  { value: "EN_CURSO", label: "En curso" },
  { value: "COMPLETADA", label: "Completada" },
  { value: "CANCELADA", label: "Cancelada" },
];
const methods: Option<ReservationFilters["paymentMethod"]>[] = [
  { value: "ALL", label: "Todos los métodos" },
  { value: "EFECTIVO", label: "Efectivo" },
  { value: "QR", label: "QR" },
];
const payments: Option<ReservationFilters["paymentState"]>[] = [
  { value: "ALL", label: "Todos los pagos" },
  { value: "PENDIENTE", label: "Con pago pendiente" },
  { value: "COMPLETADO", label: "Con pago completado" },
  { value: "FALLIDO", label: "Con pago fallido" },
  { value: "REEMBOLSADO", label: "Con pago reembolsado" },
  { value: "SIN_REGISTRO", label: "Sin pagos registrados" },
  { value: "NO_DISPONIBLE", label: "Datos de pago no disponibles" },
];
interface Props {
  filters: ReservationFilters;
  onChange: ReservationFilterChange;
  onClear: () => void;
  total: number;
  count: number;
  error: string | null;
  loading?: boolean;
  unavailable?: boolean;
}
export function ReservationFiltersToolbar({
  filters,
  onChange,
  onClear,
  total,
  count,
  error,
  loading = false,
  unavailable = false,
}: Props) {
  const id = useId();
  return (
    <section className="reservation-filters" aria-label="Filtros de reservas">
      <div className="reservation-filters__grid">
        <div className="reservation-filters__search">
          <label htmlFor={`${id}-search`}>Buscar reservas</label>
          <input
            id={`${id}-search`}
            type="search"
            placeholder="Buscar por boleta, conductor, placa..."
            value={filters.search}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange("search", event.target.value)
            }
          />
        </div>
        <div>
          <label htmlFor={`${id}-from`}>Uso desde</label>
          <input
            id={`${id}-from`}
            type="date"
            value={filters.from}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange("from", event.target.value)
            }
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </div>
        <div>
          <label htmlFor={`${id}-to`}>Uso hasta</label>
          <input
            id={`${id}-to`}
            type="date"
            value={filters.to}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange("to", event.target.value)
            }
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </div>
        <div>
          <label htmlFor={`${id}-modality`}>Modalidad de reserva</label>
          <select
            id={`${id}-modality`}
            value={filters.modality}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(
                "modality",
                selected(event.target.value, modalities, "ALL"),
              )
            }
          >
            {modalities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-status`}>Estado de reserva</label>
          <select
            id={`${id}-status`}
            value={filters.status}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange("status", selected(event.target.value, statuses, "ALL"))
            }
          >
            {statuses.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-method`}>Método de pago</label>
          <select
            id={`${id}-method`}
            value={filters.paymentMethod}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(
                "paymentMethod",
                selected(event.target.value, methods, "ALL"),
              )
            }
          >
            {methods.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-payment`}>Estado de pago</label>
          <select
            id={`${id}-payment`}
            value={filters.paymentState}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(
                "paymentState",
                selected(event.target.value, payments, "ALL"),
              )
            }
          >
            {payments.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="reservation-filters__summary">
        <span role="status">
          {loading
            ? "Cargando reservas…"
            : unavailable
              ? "Lista no disponible"
              : error
                ? "Revisa las fechas seleccionadas"
                : `Mostrando ${count} de ${total} reservas`}
        </span>
        <button type="button" className="btn btn-secondary" onClick={onClear}>
          Limpiar filtros
        </button>
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="reservation-filters__error"
        >
          {error}
        </p>
      )}
      <p className="reservation-filters__note">
        Fechas de uso en hora de Bolivia: horario reservado o permanencia
        registrada. El método incluye el elegido en la reserva y sus pagos
        registrados. Los estados de pago consultan los registros disponibles;
        una reserva puede tener varios pagos.
      </p>
      <p className="reservation-filters__note">
        Los filtros se aplican a esta lista. El calendario y los recordatorios
        mantienen su alcance habitual.
      </p>
    </section>
  );
}
