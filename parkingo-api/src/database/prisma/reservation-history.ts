import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from './prisma.service.js';

type HistoryResource =
  | 'espacio'
  | 'nivel'
  | 'tarifa'
  | 'servicio'
  | 'vehiculo'
  | 'estacionamiento'
  | 'tenant'
  | 'usuario';
const TABLES: Record<HistoryResource, string> = {
  espacio: 'espacios',
  nivel: 'niveles',
  tarifa: 'tarifas',
  servicio: 'servicios_extras',
  vehiculo: 'vehiculos',
  estacionamiento: 'estacionamientos',
  tenant: 'tenants',
  usuario: '"User"',
};
const LABELS: Record<HistoryResource, string> = {
  espacio: 'la plaza',
  nivel: 'el nivel',
  tarifa: 'la tarifa',
  servicio: 'el servicio extra',
  vehiculo: 'el vehículo',
  estacionamiento: 'el parqueo',
  tenant: 'la empresa o espacio particular',
  usuario: 'el usuario',
};

export function rethrowHistoryDeleteError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2003', 'P2034'].includes(error.code)
  ) {
    throw new ConflictException(
      'No se pudo eliminar el registro porque tiene relaciones o una operación concurrente. Actualiza la información e inténtalo de nuevo.',
    );
  }
  throw error;
}

/** Locks the affected FK parents before checking history. All statuses count, including cancelled bookings. */
export async function assertNoReservationHistory(
  tx: Prisma.TransactionClient,
  resource: HistoryResource,
  id: string,
): Promise<void> {
  // Identifiers come exclusively from this fixed map; the record ID is parameterized.
  const rows = await tx.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT id FROM ${Prisma.raw(TABLES[resource])} WHERE id = ${id} FOR UPDATE`,
  );
  if (!rows.length)
    throw new NotFoundException(
      'El registro que deseas eliminar ya no existe.',
    );

  let parkingWhere: Prisma.EstacionamientoWhereInput | undefined;
  let parkingSql: Prisma.Sql | undefined;
  if (resource === 'usuario') {
    await tx.$queryRaw`SELECT id FROM tenants WHERE "usuarioId" = ${id} ORDER BY id FOR UPDATE`;
    parkingWhere = { tenant: { usuarioId: id } };
    parkingSql = Prisma.sql`tenant_id IN (SELECT id FROM tenants WHERE "usuarioId" = ${id})`;
  } else if (resource === 'tenant') {
    parkingWhere = { tenantId: id };
    parkingSql = Prisma.sql`tenant_id = ${id}`;
  } else if (resource === 'estacionamiento') {
    parkingWhere = { id };
    parkingSql = Prisma.sql`id = ${id}`;
  }
  // Ancestor deletion must also lock existing descendants: new bookings reference those rows, not the ancestor.
  if (parkingSql) {
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM estacionamientos WHERE ${parkingSql} ORDER BY id FOR UPDATE`,
    );
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM niveles WHERE estacionamiento_id IN (SELECT id FROM estacionamientos WHERE ${parkingSql}) ORDER BY id FOR UPDATE`,
    );
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM espacios WHERE nivel_id IN (SELECT id FROM niveles WHERE estacionamiento_id IN (SELECT id FROM estacionamientos WHERE ${parkingSql})) ORDER BY id FOR UPDATE`,
    );
  } else if (resource === 'nivel') {
    await tx.$queryRaw`SELECT id FROM espacios WHERE nivel_id = ${id} ORDER BY id FOR UPDATE`;
  }
  if (resource === 'usuario') {
    await tx.$queryRaw`SELECT id FROM vehiculos WHERE propietario_id = ${id} ORDER BY id FOR UPDATE`;
  }

  let linked: { id: string } | null;
  if (resource === 'servicio') {
    linked = await tx.detalleServicioExtra.findFirst({
      where: { servicioExtraId: id },
      select: { id: true },
    });
  } else if (resource === 'usuario') {
    linked = await tx.reservacion.findFirst({
      where: {
        OR: [
          { clienteId: id },
          { operadorId: id },
          { estacionamiento: parkingWhere },
          {
            detalles: {
              some: {
                OR: [
                  { vehiculo: { propietarioId: id } },
                  { espacio: { nivel: { estacionamiento: parkingWhere } } },
                ],
              },
            },
          },
        ],
      },
      select: { id: true },
    });
    linked ??= await tx.movimiento.findFirst({
      where: { operadorId: id },
      select: { id: true },
    });
  } else if (parkingWhere) {
    linked = await tx.reservacion.findFirst({
      where: {
        OR: [
          { estacionamiento: parkingWhere },
          {
            detalles: {
              some: { espacio: { nivel: { estacionamiento: parkingWhere } } },
            },
          },
        ],
      },
      select: { id: true },
    });
  } else {
    const filters: Partial<
      Record<HistoryResource, Prisma.DetalleReservacionWhereInput>
    > = {
      espacio: { espacioId: id },
      nivel: { espacio: { nivelId: id } },
      vehiculo: { vehiculoId: id },
      tarifa: { tarifaId: id },
    };
    linked = await tx.detalleReservacion.findFirst({
      where: filters[resource]!,
      select: { id: true },
    });
  }
  if (linked) {
    throw new ConflictException(
      `No se puede eliminar ${LABELS[resource]} porque tiene reservas o movimientos relacionados. Debe conservarse para proteger el historial.`,
    );
  }
}

export async function deletePreservingHistory<T>(
  prisma: PrismaService,
  resource: HistoryResource,
  id: string,
  remove: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await assertNoReservationHistory(tx, resource, id);
        return remove(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  } catch (error) {
    rethrowHistoryDeleteError(error);
  }
}
