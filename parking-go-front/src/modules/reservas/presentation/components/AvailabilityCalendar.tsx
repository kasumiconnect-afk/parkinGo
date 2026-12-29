import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { feedbackError } from "../../../../core/utils/feedbackError";
import { useAvailabilityCalendar } from "../../application/useAvailabilityCalendar";
import {
  boliviaDate,
  calendarDateTime,
  calendarEntry,
  calendarTime,
  moveCalendarDate,
  validCalendarDate,
} from "../../domain/availabilityCalendar";
import type { CalendarEntry } from "../../domain/availabilityCalendar";
import "./AvailabilityCalendar.css";

interface Props {
  estacionamientoId: string;
}
export function AvailabilityCalendar({ estacionamientoId }: Props) {
  const uid = useId();
  const detailRef = useRef<HTMLElement>(null);
  const [date, setDate] = useState<string>(() => boliviaDate());
  const [level, setLevel] = useState<string>("");
  const [space, setSpace] = useState<string>("");
  const [history, setHistory] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    if (selectedId) detailRef.current?.focus();
  }, [selectedId]);
  const query = useAvailabilityCalendar(estacionamientoId, date);
  const data = query.data;
  const validDate = validCalendarDate(date);
  const levels = [
    ...new Map(
      data?.plazas.map((row) => [row.nivelId, row.nivelCodigo]) ?? [],
    ).entries(),
  ];
  const candidates =
    data?.plazas.filter((row) => !level || row.nivelId === level) ?? [];
  const rows = candidates.filter((row) => !space || row.id === space);
  const entries = (data?.plazas ?? []).flatMap((row) => row.intervalos);
  const selected = entries.find((interval) => interval.id === selectedId);
  const changeDate = (value: string): void => {
    setDate(value);
    setSelectedId(null);
  };
  const changeLevel = (event: ChangeEvent<HTMLSelectElement>): void => {
    setLevel(event.target.value);
    setSpace("");
    setSelectedId(null);
  };
  const hourLabels = Array.from({ length: 9 }, (_, index) => index * 3);
  const isHistory = (entry: CalendarEntry): boolean => {
    const interval = entry.interval;
    if (interval.entradaReal && !interval.salidaReal) return false;
    return (
      interval.estadoReserva === "COMPLETADA" ||
      interval.estadoReserva === "CANCELADA" ||
      interval.estadoDetalle === "CANCELADO"
    );
  };
  return (
    <section className="availability-calendar" aria-labelledby={`${uid}-title`}>
      <div className="availability-calendar__header">
        <div>
          <h2 id={`${uid}-title`}>Calendario de disponibilidad</h2>
          <p>Reservas por plaza y horario · Hora de Bolivia (UTC−4)</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!validDate || query.isFetching}
          onClick={() => void query.refetch()}
        >
          Actualizar calendario
        </button>
      </div>
      <div className="availability-calendar__filters">
        <div>
          <label htmlFor={`${uid}-date`}>Fecha del calendario</label>
          <div className="availability-calendar__date">
            <button
              type="button"
              aria-label="Día anterior"
              disabled={!validDate || date === "0001-01-01"}
              onClick={() => changeDate(moveCalendarDate(date, -1))}
            >
              ‹
            </button>
            <input
              id={`${uid}-date`}
              type="date"
              min="0001-01-01"
              max="9999-12-30"
              value={date}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                changeDate(event.target.value)
              }
            />
            <button
              type="button"
              aria-label="Día siguiente"
              disabled={!validDate || date >= "9999-12-30"}
              onClick={() => changeDate(moveCalendarDate(date, 1))}
            >
              ›
            </button>
            <button type="button" onClick={() => changeDate(boliviaDate())}>
              Hoy
            </button>
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-level`}>Nivel</label>
          <select id={`${uid}-level`} value={level} onChange={changeLevel}>
            <option value="">Todos los niveles</option>
            {levels.map(([id, code]) => (
              <option key={id} value={id}>
                {code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${uid}-space`}>Plaza</label>
          <select
            id={`${uid}-space`}
            value={space}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => {
              setSpace(event.target.value);
              setSelectedId(null);
            }}
          >
            <option value="">Todas las plazas</option>
            {candidates.map((row) => (
              <option key={row.id} value={row.id}>
                {row.nivelCodigo} · {row.codigo}
              </option>
            ))}
          </select>
        </div>
        <label className="availability-calendar__checkbox">
          <input
            type="checkbox"
            checked={history}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setHistory(event.target.checked)
            }
          />
          Mostrar canceladas y finalizadas
        </label>
      </div>
      {!validDate && <p role="alert">Selecciona una fecha válida.</p>}
      {validDate && query.isPending && (
        <p role="status">Cargando calendario…</p>
      )}
      {validDate && query.isError && (
        <div role="alert">
          <p>
            {feedbackError(
              query.error,
              "No se pudo cargar el calendario. No es posible confirmar la disponibilidad.",
            )}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void query.refetch()}
          >
            Reintentar calendario
          </button>
        </div>
      )}
      {validDate && !query.isError && data && (
        <>
          <div
            className="availability-calendar__legend"
            aria-label="Leyenda del calendario"
          >
            <span className="calendar-key calendar-key--confirmed">
              Reserva confirmada
            </span>
            <span className="calendar-key calendar-key--pending">
              Pago pendiente
            </span>
            <span className="calendar-key calendar-key--occupied">
              Ocupación registrada
            </span>
            <span className="calendar-key calendar-key--overstay">
              Exceso de estadía
            </span>
            <span className="calendar-key calendar-key--release">
              Liberación pendiente
            </span>
            <span className="calendar-key calendar-key--cancelled">
              Cancelada / finalizada
            </span>
          </div>
          <p className="availability-calendar__note">
            Las franjas sin reservas no garantizan disponibilidad: también se
            consideran los horarios de ingreso y el estado actual de la plaza.
            Una estadía sin salida registrada sigue pendiente de liberación.
          </p>
          <p className="availability-calendar__mobile-hint">
            Desplaza la tabla horizontalmente para ver todas las horas.
          </p>
          {data.plazas.length === 0 ? (
            <p role="status">
              Este parqueo todavía no tiene plazas registradas.
            </p>
          ) : rows.length === 0 ? (
            <p role="status">No hay plazas para los filtros seleccionados.</p>
          ) : (
            <div
              className="availability-calendar__scroll"
              tabIndex={0}
              role="region"
              aria-label="Horario diario por plaza"
            >
              <table className="availability-calendar__table">
                <caption>
                  Disponibilidad del {date} · {data.estacionamiento.nombre}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Plaza · estado actual</th>
                    <th scope="col">
                      <span className="availability-calendar__axis">
                        {hourLabels.map((hour) => (
                          <span
                            key={hour}
                            style={{ left: `${(hour / 24) * 100}%` }}
                          >
                            {String(hour).padStart(2, "0")}:00
                          </span>
                        ))}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const blocks = row.intervalos
                      .map((interval) => calendarEntry(interval, data))
                      .filter(
                        (entry) =>
                          entry.segments.length &&
                          (history || !isHistory(entry)),
                      );
                    return (
                      <tr key={row.id}>
                        <th scope="row">
                          <strong>{row.codigo}</strong>
                          <span>Nivel {row.nivelCodigo}</span>
                          <span
                            className={`availability-calendar__state availability-calendar__state--${row.estadoActual.toLowerCase()}`}
                          >
                            {row.estadoActual}
                          </span>
                        </th>
                        <td>
                          {blocks.length === 0 ? (
                            <div
                              className={`availability-calendar__empty ${row.estadoActual === "OCUPADO" || row.estadoActual === "MANTENIMIENTO" ? "availability-calendar__empty--check" : ""}`}
                            >
                              {row.estadoActual === "OCUPADO"
                                ? "Ocupada actualmente · confirmar salida"
                                : row.estadoActual === "MANTENIMIENTO"
                                  ? "En mantenimiento actualmente"
                                  : history
                                    ? "Sin reservas registradas en esta fecha"
                                    : "Sin reservas activas en esta fecha"}
                            </div>
                          ) : (
                            blocks.map((block) => (
                              <div
                                key={block.interval.id}
                                className="availability-calendar__booking"
                              >
                                <div className="availability-calendar__booking-label">
                                  {block.interval.codigoReserva} ·{" "}
                                  {block.interval.vehiculoPlaca ?? "Sin placa"}{" "}
                                  ·{" "}
                                  {block.interval.modalidad === "DIA"
                                    ? "Por día"
                                    : block.interval.modalidad === "MES"
                                      ? "Mensual"
                                      : "Por hora"}
                                </div>
                                <div className="availability-calendar__track">
                                  {block.segments.map((segment, index) => (
                                    <button
                                      key={`${segment.kind}-${index}`}
                                      type="button"
                                      className={`availability-calendar__segment availability-calendar__segment--${segment.kind}`}
                                      style={{
                                        left: `${segment.left}%`,
                                        width: `${segment.width}%`,
                                      }}
                                      aria-label={`${block.interval.codigoReserva} · ${segment.label} · ${calendarTime(segment.start)} a ${segment.end === data.fin ? "24:00" : calendarTime(segment.end)}`}
                                      title={`${segment.label}: ${calendarDateTime(segment.start)} — ${calendarDateTime(segment.end)}`}
                                      onClick={() =>
                                        setSelectedId(block.interval.id)
                                      }
                                    >
                                      <span>{segment.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="availability-calendar__updated">
            Consultado: {calendarDateTime(data.consultadoEn)} · Actualización
            cada 15 segundos mientras esta pantalla está activa.
          </p>
          {selected && (
            <aside
              className="availability-calendar__detail"
              aria-label="Detalle de reserva seleccionada"
              ref={detailRef}
              tabIndex={-1}
            >
              <div>
                <h3>{selected.codigoReserva}</h3>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedId(null)}
                >
                  Cerrar detalle
                </button>
              </div>
              <dl>
                <dt>Conductor</dt>
                <dd>{selected.clienteNombre}</dd>
                <dt>Vehículo</dt>
                <dd>{selected.vehiculoPlaca ?? "Sin placa registrada"}</dd>
                <dt>Estado</dt>
                <dd>
                  {selected.estadoReserva}
                  {selected.estadoDetalle === "CANCELADO"
                    ? " · Plaza cancelada"
                    : ""}
                </dd>
                <dt>Ingreso reservado</dt>
                <dd>{calendarDateTime(selected.inicioReserva)}</dd>
                <dt>Fin reservado</dt>
                <dd>{calendarDateTime(selected.finReserva)}</dd>
                <dt>Entrada real</dt>
                <dd>
                  {selected.entradaReal
                    ? calendarDateTime(selected.entradaReal)
                    : "Sin entrada registrada"}
                </dd>
                <dt>Salida real</dt>
                <dd>
                  {selected.salidaReal
                    ? calendarDateTime(selected.salidaReal)
                    : "Sin salida registrada"}
                </dd>
              </dl>
            </aside>
          )}
        </>
      )}
    </section>
  );
}
