import { Injectable } from '@nestjs/common';
import { Prisma, EstadoReserva } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { ReservaVencimientoPolicy } from '../domain/reserva-vencimiento.policy.js';
import { ReservaVencidaRepository, type ReservaVencidaResult } from './reserva-vencida.repository.js';
import { EspacioMapper } from '../../estacionamientos/mappers/espacio.mapper.js';

@Injectable()
export class PrismaReservaVencidaRepository implements ReservaVencidaRepository {
  constructor(private readonly prisma: PrismaService, private readonly policy: ReservaVencimientoPolicy) {}

  async findCandidates(now: Date, afterId?: string): Promise<string[]> {
    const cutoff = new Date(now.getTime() - Math.min(this.policy.pagoMinutos,this.policy.llegadaMinutos) * 60_000);
    const rows = await this.prisma.reservacion.findMany({
      where: {
        estado: { in: [EstadoReserva.PENDIENTE_PAGO,EstadoReserva.CONFIRMADA] },
        detalles: { some: {}, none: { movimientos: { some: { tipoMovimiento: 'ENTRADA' } } } },
        OR: [{ estado: 'PENDIENTE_PAGO', fechaCreacion: { lte: cutoff } }, { detalles: { every: { finReserva: { lte: now } } } }],
        ...(afterId ? { id: { gt: afterId } } : {}),
      },
      select: { id: true }, orderBy: { id: 'asc' }, take: 100,
    });
    return rows.map(row => row.id);
  }

  async vencerSiCorresponde(id: string, now: Date): Promise<ReservaVencidaResult | null> {
    return this.prisma.$transaction(async tx => {
      // Igual orden de bloqueo que pago/entrada: boleta y luego plazas ordenadas.
      await tx.$queryRaw`SELECT id FROM reservaciones WHERE id = ${id} FOR UPDATE`;
      const actual = await tx.reservacion.findUnique({ where: { id }, include: { pagos: true, detalles: { include: { movimientos: true } } } });
      if (!actual || !this.policy.estaVencida(actual, now)) return null;
      const rule = this.policy.getVencimiento(actual)!;
      const ids = [...new Set(actual.detalles.map(detalle => detalle.espacioId))].sort();
      if (ids.length) await tx.$queryRaw(Prisma.sql`SELECT id FROM espacios WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`);
      await tx.reservacion.update({ where: { id }, data: { estado: 'CANCELADA' } });
      await tx.detalleReservacion.updateMany({ where: { reservacionId: id, estado: 'ACTIVO' }, data: { estado: 'CANCELADO' } });
      await tx.pago.updateMany({ where: { reservacionId: id, estado: 'PENDIENTE' }, data: { estado: 'FALLIDO' } });
      const espacios: ReservaVencidaResult['espacios'] = [];
      for (const espacioId of ids) {
        const espacio = await tx.espacio.findUnique({ where: { id: espacioId }, include: { nivel: { select: { codigo: true } } } });
        // No tocar mantenimiento ni ocupaciones, aunque una boleta antigua sea inconsistente.
        if (!espacio || !['RESERVADO','DISPONIBLE'].includes(espacio.estado)) continue;
        const otros = await tx.detalleReservacion.findMany({
          where: { espacioId, reservacionId: { not: id }, estado: 'ACTIVO', reservacion: { estado: { in: ['PENDIENTE_PAGO','CONFIRMADA','EN_CURSO'] } } },
          include: { movimientos: { select: { tipoMovimiento: true } } },
        });
        const ocupado = otros.some(detalle => detalle.movimientos.some(m => m.tipoMovimiento === 'ENTRADA') && !detalle.movimientos.some(m => m.tipoMovimiento === 'SALIDA'));
        const reservado = otros.some(detalle => !detalle.movimientos.some(m => m.tipoMovimiento === 'SALIDA'));
        const estado = ocupado ? 'OCUPADO' : reservado ? 'RESERVADO' : 'DISPONIBLE';
        if (espacio.estado !== estado) {
          const updated = await tx.espacio.update({ where: { id: espacioId }, data: { estado }, include: { nivel: { select: { codigo: true } } } });
          espacios.push(EspacioMapper.toResponseDto(updated));
        }
      }
      return { id, estacionamientoId: actual.estacionamientoId, motivo: rule.motivo, espacios };
    }, { timeout: 15_000 });
  }
}
