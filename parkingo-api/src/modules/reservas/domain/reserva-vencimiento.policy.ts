import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ReservaParaVencimiento {
  estado: string;
  fechaCreacion: Date;
  qrToken?: string;
  pagos?: Array<{ estado: string; metodoPago: string }>;
  detalles: Array<{ inicioReserva: Date; finReserva: Date; movimientos?: Array<{ tipoMovimiento: string }> }>;
}
export type MotivoVencimiento = 'PAGO_NO_REALIZADO' | 'SIN_LLEGADA';
export interface VencimientoReserva { fechaLimite: Date; motivo: MotivoVencimiento; }

@Injectable()
export class ReservaVencimientoPolicy {
  readonly pagoMinutos: number;
  readonly llegadaMinutos: number;
  constructor(@Optional() config?: ConfigService) {
    this.pagoMinutos = this.minutes(config?.get<string>('RESERVA_PAGO_PLAZO_MINUTOS'));
    this.llegadaMinutos = this.minutes(config?.get<string>('RESERVA_LLEGADA_TOLERANCIA_MINUTOS'));
  }
  private minutes(value?: string): number {
    if (value == null) return 15;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1440) throw new Error('Los plazos de reserva deben ser enteros entre 1 y 1440 minutos.');
    return parsed;
  }
  getVencimiento(reserva: ReservaParaVencimiento): VencimientoReserva | null {
    if (!['PENDIENTE_PAGO', 'CONFIRMADA'].includes(reserva.estado) || !reserva.detalles.length) return null;
    if (reserva.detalles.some(detalle => detalle.movimientos?.some(movimiento => movimiento.tipoMovimiento === 'ENTRADA'))) return null;
    const created = new Date(reserva.fechaCreacion).getTime();
    const starts = reserva.detalles.map(detalle => new Date(detalle.inicioReserva).getTime());
    const ends = reserva.detalles.map(detalle => new Date(detalle.finReserva).getTime());
    if (![created,...starts,...ends].every(Number.isFinite) || starts.some((start,index) => start >= ends[index])) return null;
    const end = Math.max(...ends);
    const paid = reserva.estado === 'CONFIRMADA' || reserva.pagos?.some(pago => pago.estado === 'COMPLETADO');
    if (paid) return { fechaLimite: new Date(end), motivo: 'SIN_LLEGADA' };
    const digital = reserva.pagos?.some(pago => pago.metodoPago === 'QR') || reserva.qrToken?.startsWith('PARKINGO:PROTECTED_PENDING_PAYMENT:');
    const deadline = digital ? created + this.pagoMinutos * 60_000 : Math.max(created, Math.min(...starts)) + this.llegadaMinutos * 60_000;
    return { fechaLimite: new Date(Math.min(deadline, end)), motivo: 'PAGO_NO_REALIZADO' };
  }
  estaVencida(reserva: ReservaParaVencimiento, now = new Date()): boolean {
    const rule = this.getVencimiento(reserva);
    return Boolean(rule && now.getTime() >= rule.fechaLimite.getTime());
  }
}
