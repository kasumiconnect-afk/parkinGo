import { useCallback, useState } from 'react';
import { useOperatorParking } from '../../application/useOperatorParking';
import { useReservasEstacionamientoQuery } from '../../../reservas/application/useReservasEstacionamientoQuery';
import { ModalEscanerAccesoGarita } from '../../../host/presentation/components/ModalEscanerAccesoGarita';

export function ParkingOperatorReservationsPage() {
  const parking = useOperatorParking();
  const reservas = useReservasEstacionamientoQuery(parking.data?.id);
  const [selection, setSelection] = useState<{ token?: string; detalleId?: string } | null>(null);
  const closeScanner = useCallback(() => setSelection(null), []);

  if (parking.isPending) return <p role="status">Consultando tu parqueo asignado…</p>;
  if (parking.isError) return <div role="alert"><p>No se pudo consultar tu parqueo asignado.</p><button onClick={() => void parking.refetch()}>Reintentar</button></div>;
  if (!parking.data) return <p>No tienes un parqueo asignado. Solicita la asignación al administrador del parqueo.</p>;

  return (
    <section style={{ width: '100%', minWidth: 0 }}>
      <h1>Reservas y control de acceso</h1>
      <p><strong>{parking.data.nombre}</strong> · {parking.data.direccion}</p>
      <p>Valida el ticket, confirma el cobro pendiente y registra la entrada o salida de cada vehículo.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <button className="btn btn-primary" onClick={() => setSelection({})}>Validar ticket en garita</button>
        <button className="btn btn-secondary" disabled={reservas.isFetching} onClick={() => void reservas.refetch()}>Actualizar reservas</button>
      </div>
      {reservas.isPending && <p role="status">Cargando reservas…</p>}
      {reservas.isError && <p role="alert">No se pudieron consultar las reservas. Intenta actualizar nuevamente.</p>}
      {!reservas.isPending && !reservas.isError && !reservas.data?.length && <p>No hay reservas en tu parqueo.</p>}
      {!reservas.isError && reservas.data?.map((reserva) => (
        <article key={reserva.id} aria-label={reserva.codigoReserva} style={{ background: 'var(--bg-card, #FFFFFF)', border: '1px solid #CBD5E1', borderRadius: 12, padding: 16, marginBottom: 16, overflowWrap: 'anywhere' }}>
          <h2 style={{ fontSize: '1.1rem' }}>{reserva.codigoReserva}</h2>
          <p>{reserva.clienteNombre} · <strong>{reserva.estado}</strong> · Bs. {reserva.total.toFixed(2)}</p>
          {reserva.detalles.map((detalle) => {
            const salida = detalle.movimientos?.some((movimiento) => movimiento.tipoMovimiento === 'SALIDA');
            const entrada = detalle.movimientos?.some((movimiento) => movimiento.tipoMovimiento === 'ENTRADA');
            return <div key={detalle.id ?? detalle.espacioId} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 12 }}>
              <span>{detalle.codigoEspacio} · {detalle.vehiculoPlaca ?? 'Sin placa'} · {salida ? 'Salida registrada' : entrada ? 'Vehículo dentro' : 'Sin ingreso'}</span>
              <button className="btn btn-secondary" disabled={!detalle.id || salida || reserva.estado === 'CANCELADA' || reserva.estado === 'COMPLETADA'} onClick={() => setSelection({ token: reserva.codigoReserva, detalleId: detalle.id })}>Validar {detalle.codigoEspacio}</button>
            </div>;
          })}
        </article>
      ))}
      {selection && <ModalEscanerAccesoGarita isOpen onClose={closeScanner} estacionamientoId={parking.data.id} initialToken={selection.token} detalleReservacionId={selection.detalleId} />}
    </section>
  );
}
