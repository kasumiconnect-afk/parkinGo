import { parkingoApi, BACKEND_URL } from '../../../core/api/parkingoApi';
import type { BoletaReserva } from '../../driver/domain/DriverBooking';
import type { ReservaAccessRepository, IniciarPagoPayload, IniciarPagoResponse, ConfirmarPagoPayload, VerificarAccesoPayload, ResultadoVerificacionAcceso, RegistrarMovimientoPayload } from '../domain/ReservaAccess';

export class HttpReservaAccessRepository implements ReservaAccessRepository {
  async getReserva(id: string): Promise<BoletaReserva> { return (await parkingoApi.get<BoletaReserva>(`/reservas/${id}`)).data; }
  async iniciarPago({ reservaId, metodoPago }: IniciarPagoPayload): Promise<IniciarPagoResponse> {
    const data = (await parkingoApi.post<IniciarPagoResponse>(`/reservas/${reservaId}/iniciar-pago`, { metodoPago })).data;
    if (data.metodoPago === 'QR') {
      if (!data.qrData?.imagenUrl || data.confirmacionManual !== true) throw new Error('No se recibió un QR bancario estático válido.');
      const url = new URL(data.qrData.imagenUrl, BACKEND_URL);
      if (url.origin !== new URL(BACKEND_URL).origin || !url.pathname.startsWith('/uploads/payment_qr/')) throw new Error('La imagen QR recibida no corresponde al servidor del parqueo.');
      return { ...data, qrData: { ...data.qrData, imagenUrl: url.toString() } };
    }
    return data;
  }

  async confirmarPago({ reservaId, ...payload }: ConfirmarPagoPayload): Promise<BoletaReserva> {
    return (await parkingoApi.patch<BoletaReserva>(`/reservas/${reservaId}/confirmar-pago`, payload)).data;
  }

  async verificarAcceso(payload: VerificarAccesoPayload): Promise<ResultadoVerificacionAcceso> {
    const token = payload.token || payload.qrToken || '';
    return (await parkingoApi.post<ResultadoVerificacionAcceso>('/reservas/verificar-acceso', { ...payload, token, qrToken: token })).data;
  }

  async registrarMovimiento(payload: RegistrarMovimientoPayload): Promise<BoletaReserva> {
    return (await parkingoApi.post<BoletaReserva>('/reservas/movimiento', payload)).data;
  }

  async getReservas(estacionamientoId: string): Promise<BoletaReserva[]> {
    const response = await parkingoApi.get<BoletaReserva[]>(`/reservas/estacionamiento/${estacionamientoId}`);
    return Array.isArray(response.data) ? response.data : [];
  }
}

export const reservaAccessRepository = new HttpReservaAccessRepository();
