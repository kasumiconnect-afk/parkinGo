// src/modules/reservas/actions/iniciar-pago-reserva.action.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { EstadoReserva } from '@prisma/client';
import { ReservaVencimientoPolicy } from '../domain/reserva-vencimiento.policy.js';
import { ReservaRepository } from '../repositories/reserva.repository.js';
import { PaymentStrategyResolver } from '../strategies/payment-strategy.resolver.js';
import { IniciarPagoDto, InicioPagoResponseDto } from '../dto/pago.dto.js';

@Injectable()
export class IniciarPagoReservaAction {
  constructor(
    private readonly reservaRepo: ReservaRepository,
    private readonly paymentStrategyResolver: PaymentStrategyResolver,
    @Optional() private readonly vencimiento: ReservaVencimientoPolicy = new ReservaVencimientoPolicy(),
  ) {}

  async execute(
    reservaId: string,
    user: { id?: string; userId?: string; role?: string; roleName?: string },
    dto: IniciarPagoDto,
  ): Promise<InicioPagoResponseDto> {
    const userId = user.userId || user.id;
    if (!userId) {
      throw new ForbiddenException('Usuario no autenticado');
    }

    const reserva = await this.reservaRepo.findById(reservaId);
    if (!reserva) {
      throw new NotFoundException(`La reserva con ID "${reservaId}" no existe`);
    }
    if (reserva.clienteId !== userId) {
      throw new ForbiddenException('Solo el conductor titular puede consultar las instrucciones de pago de esta reserva.');
    }

    if (reserva.estado !== EstadoReserva.PENDIENTE_PAGO) {
      throw new BadRequestException(
        `La reserva no está en estado PENDIENTE_PAGO. Estado actual: "${reserva.estado}"`,
      );
    }
    const limite = this.vencimiento.getVencimiento(reserva);
    if (this.vencimiento.estaVencida(reserva)) {
      throw new BadRequestException('La reserva venció y no admite nuevos intentos de pago.');
    }

    // Resolver la estrategia (EFECTIVO o QR)
    const strategy = this.paymentStrategyResolver.resolve(dto.metodoPago);

    const inicio = await strategy.iniciarPago({
      reservacionId: reserva.id,
      codigoReserva: reserva.codigoReserva,
      montoTotal: reserva.total,
      clienteId: reserva.clienteId,
      estacionamientoId: reserva.estacionamientoId,
    });

    return {
      metodoPago: inicio.metodoPago,
      requiereAccionCliente: inicio.requiereAccionCliente,
      confirmacionManual: inicio.confirmacionManual,
      qrData: inicio.qrData ? {
        ...inicio.qrData,
        expiraEn: limite ? new Date(Math.min(new Date(inicio.qrData.expiraEn).getTime(), limite.fechaLimite.getTime())).toISOString() : inicio.qrData.expiraEn,
      } : undefined,
      instrucciones: limite
        ? `${inicio.instrucciones ?? ''} La reserva se conserva como máximo hasta ${limite.fechaLimite.toLocaleString('es-BO', { timeZone: 'America/La_Paz' })} (hora de Bolivia). Reintentar el pago no extiende este plazo.`
        : inicio.instrucciones,
    };
  }
}

