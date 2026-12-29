import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { QrEstaticoRepository } from '../repositories/qr-estatico.repository.js';
import type {
  PaymentStrategy,
  MetodoPagoTipo,
  IniciarPagoParams,
  InicioPagoResult,
  ConfirmarPagoParams,
  ResultadoPago,
} from './payment-strategy.interface.js';

@Injectable()
export class QrPaymentStrategy implements PaymentStrategy {
  readonly metodo: MetodoPagoTipo = 'QR';
  constructor(private readonly qrRepository: QrEstaticoRepository) {}

  async iniciarPago(params: IniciarPagoParams): Promise<InicioPagoResult> {
    const qr = await this.qrRepository.findByEstacionamiento(
      params.estacionamientoId,
    );
    if (!qr)
      throw new ServiceUnavailableException(
        'Este parqueo todavía no tiene un QR bancario configurado. Consulta al operador.',
      );
    if (Date.parse(qr.validoHasta) <= Date.now())
      throw new BadRequestException(
        'El QR bancario del parqueo venció. Solicita al operador una imagen vigente antes de transferir.',
      );
    return {
      metodoPago: this.metodo,
      requiereAccionCliente: true,
      confirmacionManual: true,
      qrData: { ...qr, expiraEn: qr.validoHasta },
      instrucciones: `Transfiere Bs. ${params.montoTotal.toFixed(2)} con el QR bancario del parqueo y comunica la boleta ${params.codigoReserva} al operador. El pago seguirá pendiente hasta que el personal compruebe la transferencia.`,
    };
  }

  async confirmarPago(params: ConfirmarPagoParams): Promise<ResultadoPago> {
    if (
      !['PARKING_OPERATOR', 'HOST', 'PARKING_ADMIN', 'SUPER_ADMIN'].includes(
        params.rolCobrador ?? '',
      ) ||
      !params.usuarioCobradorId
    ) {
      throw new ForbiddenException(
        'Solo el personal autorizado del parqueo puede confirmar una transferencia QR.',
      );
    }
    if (params.confirmadoManualmente !== true)
      throw new BadRequestException(
        'Confirma que verificaste el abono en la cuenta bancaria del parqueo.',
      );
    return {
      metodoPago: this.metodo,
      estadoPago: 'COMPLETADO',
      montoCobrado: params.montoTotal,
      referencia: params.referenciaExterna,
      fechaPago: new Date(),
    };
  }
}
