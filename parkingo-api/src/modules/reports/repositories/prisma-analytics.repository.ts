import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { AnalyticsRepository, type AnalyticsSnapshot } from './analytics.repository.js';

@Injectable()
export class PrismaAnalyticsRepository implements AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getSnapshot(year: number): Promise<AnalyticsSnapshot> {
    // PostgreSQL stores these Prisma timestamps in UTC. Report months use Bolivia (UTC-4).
    const start = new Date(Date.UTC(year, 0, 1, 4));
    const end = new Date(Date.UTC(year + 1, 0, 1, 4));
    const published = { nivel: { estacionamiento: { estado: 'APROBADO' as const } } };
    return this.prisma.$transaction(async tx => {
      const [totalUsers, parkingAdmins, drivers, approvedParkings, publishedSpaces, occupiedSpaces, maintenanceSpaces, reservations, cancelledReservations, monthly] = await Promise.all([
        tx.user.count({ where: { status: { not: 'DELETED' } } }),
        tx.user.count({ where: { status: { not: 'DELETED' }, role: { name: 'PARKING_ADMIN' } } }),
        tx.user.count({ where: { status: { not: 'DELETED' }, role: { name: 'DRIVER' } } }),
        tx.estacionamiento.count({ where: { estado: 'APROBADO' } }),
        tx.espacio.count({ where: published }),
        tx.espacio.count({ where: { ...published, estado: 'OCUPADO' } }),
        tx.espacio.count({ where: { ...published, estado: 'MANTENIMIENTO' } }),
        tx.reservacion.count(),
        tx.reservacion.count({ where: { estado: 'CANCELADA' } }),
        tx.$queryRaw<Array<{ month: number; count: bigint }>>`
          SELECT EXTRACT(MONTH FROM (fecha_creacion - INTERVAL '4 hours'))::int AS month,
                 COUNT(*) AS count
          FROM reservaciones
          WHERE fecha_creacion >= ${start} AND fecha_creacion < ${end}
          GROUP BY 1 ORDER BY 1
        `,
      ]);
      return { totalUsers, parkingAdmins, drivers, approvedParkings, publishedSpaces, occupiedSpaces, maintenanceSpaces, reservations, cancelledReservations, monthlyReservations: monthly.map(item => ({ month: item.month, count: Number(item.count) })) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
}
