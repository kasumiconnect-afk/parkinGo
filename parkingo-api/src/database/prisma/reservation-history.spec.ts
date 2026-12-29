import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, it, expect, vi } from 'vitest';
import {
  assertNoReservationHistory,
  deletePreservingHistory,
} from './reservation-history.js';
import type { PrismaService } from './prisma.service.js';

const resources = [
  'espacio',
  'nivel',
  'tarifa',
  'servicio',
  'vehiculo',
  'estacionamiento',
  'tenant',
  'usuario',
] as const;
function setup(linked = false) {
  const find = () =>
    vi.fn().mockResolvedValue(linked ? { id: 'history' } : null);
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'target' }]),
    detalleReservacion: { findFirst: find() },
    detalleServicioExtra: { findFirst: find() },
    reservacion: { findFirst: find() },
    movimiento: { findFirst: find() },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (value: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  return { prisma: prisma as unknown as PrismaService, tx };
}
describe('Protección del historial de reservas en borrados', () => {
  it.each(resources)(
    'bloquea %s si hay historial y no ejecuta el borrado',
    async (resource) => {
      const { prisma } = setup(true);
      const remove = vi.fn();
      await expect(
        deletePreservingHistory(prisma, resource, 'target', remove),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(remove).not.toHaveBeenCalled();
    },
  );
  it.each(resources)(
    'permite borrar %s sin historial usando la misma transacción',
    async (resource) => {
      const { prisma, tx } = setup();
      const remove = vi.fn().mockResolvedValue({ id: 'target' });
      await expect(
        deletePreservingHistory(prisma, resource, 'target', remove),
      ).resolves.toEqual({ id: 'target' });
      expect(remove).toHaveBeenCalledWith(tx);
      expect(tx.$queryRaw).toHaveBeenCalled();
    },
  );
  it('protege un operador con movimientos aunque ya no figure en la cabecera de la reserva', async () => {
    const { prisma, tx } = setup();
    tx.movimiento.findFirst.mockResolvedValue({ id: 'movement' });
    const remove = vi.fn();
    await expect(
      deletePreservingHistory(prisma, 'usuario', 'target', remove),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(remove).not.toHaveBeenCalled();
  });
  it('no limita la comprobación a reservas activas ni a detalles activos', async () => {
    const { tx } = setup(true);
    await expect(
      assertNoReservationHistory(
        tx as unknown as Prisma.TransactionClient,
        'espacio',
        'target',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.detalleReservacion.findFirst).toHaveBeenCalledWith({
      where: { espacioId: 'target' },
      select: { id: true },
    });
  });
  it('una eliminación concurrente previa devuelve 404, sin continuar', async () => {
    const { prisma, tx } = setup();
    tx.$queryRaw.mockResolvedValue([]);
    const remove = vi.fn();
    await expect(
      deletePreservingHistory(prisma, 'vehiculo', 'target', remove),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(remove).not.toHaveBeenCalled();
  });
  it.each(['P2003', 'P2034'])(
    'presenta %s como conflicto y conserva la transacción fallida',
    async (code) => {
      const { prisma } = setup();
      const remove = vi
        .fn()
        .mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('Concurrent operation', {
            code,
            clientVersion: 'test',
          }),
        );
      await expect(
        deletePreservingHistory(prisma, 'espacio', 'target', remove),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );
  it('no oculta fallos inesperados del almacenamiento', async () => {
    const { prisma } = setup();
    const error = new Error('Connection lost');
    await expect(
      deletePreservingHistory(
        prisma,
        'espacio',
        'target',
        vi.fn().mockRejectedValue(error),
      ),
    ).rejects.toBe(error);
  });
});
