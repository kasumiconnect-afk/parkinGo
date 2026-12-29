import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import {
  DisponibilidadRepository,
  type DisponibilidadAccess,
  type DisponibilidadSnapshot,
} from './disponibilidad.repository.js';

@Injectable()
export class PrismaDisponibilidadRepository implements DisponibilidadRepository {
  constructor(private readonly prisma: PrismaService) {}
  async read(
    estacionamientoId: string,
    access: DisponibilidadAccess,
    inicio: Date,
    fin: Date,
  ): Promise<DisponibilidadSnapshot | null> {
    const parking = await this.prisma.estacionamiento.findFirst({
      where: {
        id: estacionamientoId,
        ...(access.type === 'owner'
          ? { tenant: { usuarioId: access.userId } }
          : {}),
        ...(access.type === 'operator'
          ? { operadores: { some: { id: access.userId } } }
          : {}),
      },
      select: {
        id: true,
        nombre: true,
        niveles: {
          orderBy: { codigo: 'asc' },
          select: {
            id: true,
            codigo: true,
            espacios: {
              orderBy: { codigoEspacio: 'asc' },
              select: {
                id: true,
                codigoEspacio: true,
                estado: true,
                tipo: true,
                modalidad: true,
                detallesReservacion: {
                  // Include old stays still physically present, as well as real occupancy crossing this day.
                  where: {
                    OR: [
                      {
                        inicioReserva: { lt: fin },
                        finReserva: { gt: inicio },
                      },
                      {
                        movimientos: {
                          some: {
                            tipoMovimiento: 'ENTRADA',
                            fechaHora: { lt: fin },
                          },
                        },
                        NOT: {
                          movimientos: {
                            some: {
                              tipoMovimiento: 'SALIDA',
                              fechaHora: { lte: inicio },
                            },
                          },
                        },
                      },
                    ],
                  },
                  orderBy: [{ inicioReserva: 'asc' }, { id: 'asc' }],
                  select: {
                    id: true,
                    estado: true,
                    inicioReserva: true,
                    finReserva: true,
                    vehiculo: { select: { placa: true } },
                    reservacion: {
                      select: {
                        id: true,
                        codigoReserva: true,
                        estado: true,
                        modalidad: true,
                        cliente: {
                          select: { firstName: true, lastName: true },
                        },
                      },
                    },
                    movimientos: {
                      orderBy: { fechaHora: 'asc' },
                      select: { tipoMovimiento: true, fechaHora: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!parking) return null;
    return {
      estacionamiento: { id: parking.id, nombre: parking.nombre },
      plazas: parking.niveles.flatMap((nivel) =>
        nivel.espacios.map((espacio) => ({
          id: espacio.id,
          codigo: espacio.codigoEspacio,
          nivelId: nivel.id,
          nivelCodigo: nivel.codigo,
          estadoActual: espacio.estado,
          tipo: espacio.tipo,
          modalidad: espacio.modalidad,
          intervalos: espacio.detallesReservacion.map((detalle) => ({
            id: detalle.id,
            reservaId: detalle.reservacion.id,
            codigoReserva: detalle.reservacion.codigoReserva,
            estadoReserva: detalle.reservacion.estado,
            estadoDetalle: detalle.estado,
            modalidad: detalle.reservacion.modalidad,
            inicioReserva: detalle.inicioReserva.toISOString(),
            finReserva: detalle.finReserva.toISOString(),
            entradaReal:
              detalle.movimientos
                .find((m) => m.tipoMovimiento === 'ENTRADA')
                ?.fechaHora.toISOString() ?? null,
            salidaReal:
              detalle.movimientos
                .find((m) => m.tipoMovimiento === 'SALIDA')
                ?.fechaHora.toISOString() ?? null,
            clienteNombre:
              `${detalle.reservacion.cliente.firstName} ${detalle.reservacion.cliente.lastName}`.trim(),
            vehiculoPlaca: detalle.vehiculo?.placa ?? null,
          })),
        })),
      ),
    };
  }
}
