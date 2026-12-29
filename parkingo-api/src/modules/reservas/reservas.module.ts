import { GetDisponibilidadAction } from './actions/get-disponibilidad.action.js';
import { DisponibilidadRepository } from './repositories/disponibilidad.repository.js';
import { PrismaDisponibilidadRepository } from './repositories/prisma-disponibilidad.repository.js';
import { Module } from '@nestjs/common';
import { QrEstaticoRepository } from './repositories/qr-estatico.repository.js';
import { FileQrEstaticoRepository } from './repositories/file-qr-estatico.repository.js';
import { ReservaVencimientoPolicy } from './domain/reserva-vencimiento.policy.js';
import { ReservaVencidaRepository } from './repositories/reserva-vencida.repository.js';
import { PrismaReservaVencidaRepository } from './repositories/prisma-reserva-vencida.repository.js';
import { VencerReservasAction } from './actions/vencer-reservas.action.js';
import { ReservaVencimientoWorker } from './services/reserva-vencimiento-worker.service.js';
import { ReservasController } from './controllers/reservas.controller.js';
import { CotizarReservaAction } from './actions/cotizar-reserva.action.js';
import { CrearReservaAction } from './actions/crear-reserva.action.js';
import { GetMisReservasAction } from './actions/get-mis-reservas.action.js';
import { GetReservasEstacionamientoAction } from './actions/get-reservas-estacionamiento.action.js';
import { GetReservaByIdAction } from './actions/get-reserva-by-id.action.js';
import { CancelarReservaAction } from './actions/cancelar-reserva.action.js';
import { IniciarPagoReservaAction } from './actions/iniciar-pago-reserva.action.js';
import { ConfirmarPagoReservaAction } from './actions/confirmar-pago-reserva.action.js';
import { VerificarAccesoReservaAction } from './actions/verificar-acceso-reserva.action.js';
import { RegistrarMovimientoReservaAction } from './actions/registrar-movimiento-reserva.action.js';
import { EfectivoPaymentStrategy } from './strategies/efectivo-payment.strategy.js';
import { QrPaymentStrategy } from './strategies/qr-payment.strategy.js';
import { PaymentStrategyResolver } from './strategies/payment-strategy.resolver.js';
import { ReservaRepository } from './repositories/reserva.repository.js';
import { PrismaReservaRepository } from './repositories/prisma-reserva.repository.js';

@Module({
  controllers: [ReservasController],
  providers: [
    GetDisponibilidadAction,
    { provide: DisponibilidadRepository, useClass: PrismaDisponibilidadRepository },
    { provide: QrEstaticoRepository, useClass: FileQrEstaticoRepository },
    ReservaVencimientoPolicy,
    { provide: ReservaVencidaRepository, useClass: PrismaReservaVencidaRepository },
    VencerReservasAction,
    ReservaVencimientoWorker,
    CotizarReservaAction,
    CrearReservaAction,
    GetMisReservasAction,
    GetReservasEstacionamientoAction,
    GetReservaByIdAction,
    CancelarReservaAction,
    IniciarPagoReservaAction,
    ConfirmarPagoReservaAction,
    VerificarAccesoReservaAction,
    RegistrarMovimientoReservaAction,
    EfectivoPaymentStrategy,
    QrPaymentStrategy,
    PaymentStrategyResolver,
    {
      provide: ReservaRepository,
      useClass: PrismaReservaRepository,
    },
  ],
  exports: [ReservaRepository, PaymentStrategyResolver],
})
export class ReservasModule {}
