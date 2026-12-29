import { Injectable, Optional, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { ReservaVencimientoPolicy } from '../domain/reserva-vencimiento.policy.js';
import {
  Prisma,
  EstadoReserva,
  EstadoDetalleReserva,
  EstadoPago,
  TipoMovimiento,
  EstadoEspacio,
} from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import {
  ReservaRepository,
  CreateReservaData,
  ReservacionConRelaciones,
  RegistrarPagoData,
} from './reserva.repository.js';

@Injectable()
export class PrismaReservaRepository implements ReservaRepository {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly vencimiento: ReservaVencimientoPolicy = new ReservaVencimientoPolicy()) {}

  private readonly includeRelaciones = {
    estacionamiento: {
      select: {
        id: true,
        nombre: true,
        direccion: true,
      },
    },
    cliente: {
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
      },
    },
    operador: {
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
      },
    },
    pagos: {
      select: {
        id: true,
        monto: true,
        metodoPago: true,
        estado: true,
        fechaPago: true,
      },
    },
    detalles: {
      include: {
        espacio: {
          select: {
            id: true,
            codigoEspacio: true,
            tipo: true,
          },
        },
        vehiculo: {
          select: {
            id: true,
            placa: true,
            modelo: true,
            color: true,
          },
        },
        serviciosExtras: {
          include: {
            servicioExtra: {
              select: {
                id: true,
                nombre: true,
                precio: true,
              },
            },
          },
        },
        movimientos: {
          include: {
            operador: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
          orderBy: {
            fechaHora: 'asc' as const,
          },
        },
      },
    },
  };

  async verificarColisionEspacios(
    espaciosIds: string[],
    inicio: Date,
    fin: Date,
  ): Promise<{ espacioId: string; codigoEspacio: string; conflictoCon: string }[]> {
    if (espaciosIds.length === 0) return [];

    // Busca detalles en intervalos superpuestos: inicioA < finB && finA > inicioB
    const colisiones = await this.prisma.detalleReservacion.findMany({
      where: {
        espacioId: { in: espaciosIds },
        estado: EstadoDetalleReserva.ACTIVO,
        reservacion: {
          estado: {
            in: [
              EstadoReserva.PENDIENTE_PAGO,
              EstadoReserva.CONFIRMADA,
              EstadoReserva.EN_CURSO,
            ],
          },
        },
        // Superposición de intervalo:
        AND: [
          { inicioReserva: { lt: fin } },
          { finReserva: { gt: inicio } },
        ],
      },
      include: {
        espacio: {
          select: {
            codigoEspacio: true,
          },
        },
        reservacion: {
          select: {
            codigoReserva: true,
          },
        },
      },
    });

    return colisiones.map((c) => ({
      espacioId: c.espacioId,
      codigoEspacio: c.espacio.codigoEspacio,
      conflictoCon: c.reservacion.codigoReserva,
    }));
  }

  async create(data: CreateReservaData): Promise<ReservacionConRelaciones> {
    return this.prisma.$transaction(async (tx) => {
      const ids = [...new Set(data.detalles.map((d) => d.espacioId))].sort();
      if (ids.length !== data.detalles.length || !ids.length) {
        throw new BadRequestException('Selecciona plazas distintas para la reserva.');
      }
      const bloqueadas = await tx.$queryRaw<Array<{ id: string; estado: string }>>(Prisma.sql`SELECT id, estado FROM espacios WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`);
      if (bloqueadas.some(espacio => espacio.estado === 'MANTENIMIENTO' || espacio.estado === 'OCUPADO')) {
        throw new ConflictException('Una plaza está ocupada o en mantenimiento. Selecciona otra plaza.');
      }
      const vehiculosIds = [...new Set(data.detalles.flatMap(detalle => detalle.vehiculoId ? [detalle.vehiculoId] : []))];
      if (vehiculosIds.length && await tx.vehiculo.count({ where: { id: { in: vehiculosIds }, propietarioId: data.clienteId } }) !== vehiculosIds.length) {
        throw new BadRequestException('Los vehículos seleccionados deben pertenecer al conductor de la reserva.');
      }
      for (const detalle of data.detalles) {
        const colision = await tx.detalleReservacion.findFirst({
          where: {
            espacioId: detalle.espacioId,
            estado: EstadoDetalleReserva.ACTIVO,
            reservacion: { estado: { in: [EstadoReserva.PENDIENTE_PAGO, EstadoReserva.CONFIRMADA, EstadoReserva.EN_CURSO] } },
            inicioReserva: { lt: detalle.finReserva },
            finReserva: { gt: detalle.inicioReserva },
          },
        });
        if (colision) throw new ConflictException('Una plaza acaba de reservarse para ese horario. Actualiza la disponibilidad.');
      }
      // 1. Crear boleta cabecera
      const reservacion = await tx.reservacion.create({
        data: {
          codigoReserva: data.codigoReserva,
          qrToken: data.qrToken,
          total: data.total,
          modalidad: data.modalidad,
          estado: EstadoReserva.PENDIENTE_PAGO,
          estacionamientoId: data.estacionamientoId,
          clienteId: data.clienteId,
          operadorId: data.operadorId,
        },
      });

      // Registrar método de pago inicial pendiente
      if (data.metodoPago) {
        await tx.pago.create({
          data: {
            reservacionId: reservacion.id,
            monto: data.total,
            metodoPago: data.metodoPago,
            estado: EstadoPago.PENDIENTE,
          },
        });
      }

      // 2. Crear detalles de espacios y sus extras correspondientes
      for (const detalleData of data.detalles) {
        const detalle = await tx.detalleReservacion.create({
          data: {
            reservacionId: reservacion.id,
            espacioId: detalleData.espacioId,
            vehiculoId: detalleData.vehiculoId,
            tarifaId: detalleData.tarifaId,
            inicioReserva: detalleData.inicioReserva,
            finReserva: detalleData.finReserva,
            precioUnitarioAplicado: detalleData.precioUnitarioAplicado,
            subtotal: detalleData.subtotal,
            estado: EstadoDetalleReserva.ACTIVO,
          },
        });

        // 3. Crear extras vinculados a este detalle de espacio
        if (detalleData.serviciosExtras && detalleData.serviciosExtras.length > 0) {
          for (const extra of detalleData.serviciosExtras) {
            await tx.detalleServicioExtra.create({
              data: {
                detalleReservacionId: detalle.id,
                servicioExtraId: extra.servicioExtraId,
                cantidad: extra.cantidad,
                precioUnitarioAplicado: extra.precioUnitarioAplicado,
                subtotal: extra.subtotal,
              },
            });
          }
        }

        // 4. Actualizar estado del espacio físico a RESERVADO
        if (detalleData.espacioId) {
          await tx.espacio.update({
            where: { id: detalleData.espacioId },
            data: { estado: EstadoEspacio.RESERVADO },
          });
        }
      }

      // 5. Retornar la boleta completa con todas sus relaciones
      const creada = await tx.reservacion.findUniqueOrThrow({
        where: { id: reservacion.id },
        include: this.includeRelaciones,
      });

      return creada as unknown as ReservacionConRelaciones;
    });
  }

  async findById(id: string): Promise<ReservacionConRelaciones | null> {
    const res = await this.prisma.reservacion.findUnique({
      where: { id },
      include: this.includeRelaciones,
    });
    return res as unknown as ReservacionConRelaciones | null;
  }

  async findByCodigo(codigoReserva: string): Promise<ReservacionConRelaciones | null> {
    const res = await this.prisma.reservacion.findUnique({
      where: { codigoReserva },
      include: this.includeRelaciones,
    });
    return res as unknown as ReservacionConRelaciones | null;
  }

  async findByQrToken(qrToken: string): Promise<ReservacionConRelaciones | null> {
    const res = await this.prisma.reservacion.findFirst({
      where: { qrToken },
      include: this.includeRelaciones,
    });
    return res as unknown as ReservacionConRelaciones | null;
  }

  async findByClienteId(clienteId: string): Promise<ReservacionConRelaciones[]> {
    const list = await this.prisma.reservacion.findMany({
      where: { clienteId },
      include: this.includeRelaciones,
      orderBy: { fechaCreacion: 'desc' },
    });
    return list as unknown as ReservacionConRelaciones[];
  }

  async findByEstacionamientoId(
    estacionamientoId: string,
  ): Promise<ReservacionConRelaciones[]> {
    const list = await this.prisma.reservacion.findMany({
      where: { estacionamientoId },
      include: this.includeRelaciones,
      orderBy: { fechaCreacion: 'desc' },
    });
    return list as unknown as ReservacionConRelaciones[];
  }

  async cancelar(id: string): Promise<ReservacionConRelaciones> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM reservaciones WHERE id = ${id} FOR UPDATE`;
      const actual = await tx.reservacion.findUnique({ where: { id } });
      if (!actual) throw new NotFoundException('Reserva no encontrada');
      if (actual.estado !== EstadoReserva.PENDIENTE_PAGO && actual.estado !== EstadoReserva.CONFIRMADA) {
        throw new BadRequestException('Solo se pueden cancelar reservas pendientes o confirmadas sin ingreso.');
      }
      // 1. Obtener detalles para liberar los espacios asociados
      const detalles = await tx.detalleReservacion.findMany({
        where: { reservacionId: id },
        select: { espacioId: true },
      });

      for (const det of detalles) {
        if (det.espacioId) {
          await tx.espacio.update({
            where: { id: det.espacioId },
            data: { estado: EstadoEspacio.DISPONIBLE },
          });
        }
      }

      // 2. Cancelar detalles
      await tx.detalleReservacion.updateMany({
        where: { reservacionId: id },
        data: { estado: EstadoDetalleReserva.CANCELADO },
      });

      // 3. Cancelar boleta
      const cancelada = await tx.reservacion.update({
        where: { id },
        data: { estado: EstadoReserva.CANCELADA },
        include: this.includeRelaciones,
      });

      return cancelada as unknown as ReservacionConRelaciones;
    });
  }

  async registrarPagoYConfirmar(
    id: string,
    data: RegistrarPagoData,
  ): Promise<ReservacionConRelaciones> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM reservaciones WHERE id = ${id} FOR UPDATE`;
      const actual = await tx.reservacion.findUnique({ where: { id }, include: { pagos: true, detalles: { include: { movimientos: true } } } });
      if (!actual) throw new NotFoundException('Reserva no encontrada');
      if (actual.estado !== EstadoReserva.PENDIENTE_PAGO) {
        throw new BadRequestException('El pago ya fue registrado o la reserva dejó de estar pendiente.');
      }
      if (this.vencimiento.estaVencida(actual)) {
        throw new BadRequestException('La reserva venció. No es posible confirmar el pago; crea una nueva reserva.');
      }
      // 1. Crear el pago asociado
      await tx.pago.create({
        data: {
          reservacionId: id,
          monto: data.monto,
          metodoPago: data.metodoPago,
          estado: EstadoPago.COMPLETADO,
          fechaPago: data.fechaPago || new Date(),
        },
      });

      // 2. Confirmar la reservación y opcionalmente actualizar qrToken emitido
      const confirmada = await tx.reservacion.update({
        where: { id },
        data: {
          estado: EstadoReserva.CONFIRMADA,
          ...(data.operadorId ? { operadorId: data.operadorId } : {}),
          ...(data.qrToken ? { qrToken: data.qrToken } : {}),
        },
        include: this.includeRelaciones,
      });

      return confirmada as unknown as ReservacionConRelaciones;
    });
  }

  async registrarMovimiento(
    reservacionId: string,
    detalleReservacionId: string,
    tipoMovimiento: 'ENTRADA' | 'SALIDA',
    operadorId?: string | null,
    notas?: string | null,
  ): Promise<ReservacionConRelaciones> {
    return this.prisma.$transaction(async (tx) => {
      // Serializar movimientos de la misma boleta y comprobar el estado dentro de la transacción.
      await tx.$queryRaw`SELECT id FROM reservaciones WHERE id = ${reservacionId} FOR UPDATE`;
      const actual = await tx.reservacion.findUnique({
        where: { id: reservacionId },
        include: { detalles: { include: { movimientos: true } } },
      });
      if (!actual) throw new NotFoundException('Reserva no encontrada');
      const detalle = actual.detalles.find((d) => d.id === detalleReservacionId);
      if (!detalle) throw new NotFoundException('La plaza no pertenece a esta reserva');
      if (actual.estado !== EstadoReserva.CONFIRMADA && actual.estado !== EstadoReserva.EN_CURSO) {
        throw new BadRequestException('La reserva debe estar pagada y habilitada para registrar movimientos.');
      }
      if (tipoMovimiento === 'ENTRADA' && (this.vencimiento.estaVencida(actual) || new Date(detalle.finReserva).getTime() <= Date.now())) {
        throw new BadRequestException('El horario de ingreso de esta reserva ya venció.');
      }
      const entrada = detalle.movimientos.some((m) => m.tipoMovimiento === 'ENTRADA');
      const salida = detalle.movimientos.some((m) => m.tipoMovimiento === 'SALIDA');
      if (salida || (tipoMovimiento === 'ENTRADA' ? entrada : !entrada)) {
        throw new BadRequestException('Movimiento duplicado o salida sin entrada previa en esta plaza.');
      }

      // 2. Crear el registro del movimiento
      await tx.movimiento.create({
        data: {
          tipoMovimiento: tipoMovimiento as TipoMovimiento,
          fechaHora: new Date(),
          operadorId: operadorId || null,
          detalleReservacionId,
          notas: notas || null,
        },
      });

      // 3. Determinar nuevos estados de la reserva y del espacio
      const todasSalieron = tipoMovimiento === 'SALIDA' && actual.detalles.every((d) =>
        d.id === detalleReservacionId || d.movimientos.some((m) => m.tipoMovimiento === 'SALIDA'),
      );
      const nuevoEstadoReserva = todasSalieron ? EstadoReserva.COMPLETADA : EstadoReserva.EN_CURSO;
      const nuevoEstadoEspacio =
        tipoMovimiento === 'ENTRADA' ? EstadoEspacio.OCUPADO : EstadoEspacio.DISPONIBLE;

      if (detalle?.espacioId) {
        await tx.espacio.update({
          where: { id: detalle.espacioId },
          data: { estado: nuevoEstadoEspacio },
        });
      }

      // 4. Actualizar estado de la reservación
      const resActualizada = await tx.reservacion.update({
        where: { id: reservacionId },
        data: {
          estado: nuevoEstadoReserva,
          ...(operadorId ? { operadorId } : {}),
        },
        include: this.includeRelaciones,
      });

      return resActualizada as unknown as ReservacionConRelaciones;
    });
  }
}
