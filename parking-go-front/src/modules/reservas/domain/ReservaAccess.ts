import type { MovimientoReserva, BoletaReserva } from '../../driver/domain/DriverBooking';

export interface IniciarPagoPayload {
  reservaId: string;
  metodoPago: 'EFECTIVO' | 'QR';
}

export interface IniciarPagoResponse {
  metodoPago: 'EFECTIVO' | 'QR';
  requiereAccionCliente: boolean;
  confirmacionManual?: boolean;
  qrData?: {
    imagenUrl: string;
    banco: string;
    titular: string;
    validoHasta: string;
    expiraEn: string;
  };
  instrucciones?: string;
}

export interface ConfirmarPagoPayload {
  confirmadoManualmente?: boolean;
  reservaId: string;
  metodoPago: 'EFECTIVO' | 'QR';
  montoEntregado?: number;
  notas?: string;
  referenciaExterna?: string;
}

export interface VerificarAccesoPayload {
  token?: string;
  qrToken?: string;
  estacionamientoId?: string;
  detalleReservacionId?: string;
}

export interface ResultadoVerificacionAcceso {
  valido: boolean;
  mensaje: string;
  reservaId?: string;
  codigoReserva?: string;
  clienteNombre?: string;
  clienteEmail?: string;
  clienteTelefono?: string | null;
  vehiculoPlaca?: string;
  vehiculoModelo?: string;
  espacioCodigo?: string;
  estadoReserva?: string;
  metodoPago?: 'EFECTIVO' | 'QR';
  estadoPago?: 'PENDIENTE' | 'COMPLETADO';
  montoTotal?: number;
  horaIngreso?: string;
  duracionHoras?: number;
  requiereCobroEfectivo?: boolean;
  siguienteAccion?: 'ENTRADA' | 'SALIDA' | null;
  horaEntradaReal?: string | null;
  horaSalidaReal?: string | null;
  detalleReservacionId?: string;
  movimientos?: MovimientoReserva[];
}

export interface RegistrarMovimientoPayload {
  token?: string;
  codigoReserva?: string;
  reservaId?: string;
  detalleReservacionId?: string;
  tipoMovimiento: 'ENTRADA' | 'SALIDA';
  notas?: string;
}

export interface ReservaAccessRepository {
  getReserva(id: string): Promise<BoletaReserva>;
  iniciarPago(payload: IniciarPagoPayload): Promise<IniciarPagoResponse>;
  confirmarPago(payload: ConfirmarPagoPayload): Promise<BoletaReserva>;
  verificarAcceso(payload: VerificarAccesoPayload): Promise<ResultadoVerificacionAcceso>;
  registrarMovimiento(payload: RegistrarMovimientoPayload): Promise<BoletaReserva>;
  getReservas(estacionamientoId: string): Promise<BoletaReserva[]>;
}

