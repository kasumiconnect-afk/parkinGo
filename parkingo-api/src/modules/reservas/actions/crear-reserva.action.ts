import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { ReservaRepository } from '../repositories/reserva.repository.js';
import { CrearReservaDto } from '../dto/crear-reserva.dto.js';
import { BoletaReservaResponseDto } from '../dto/reserva-response.dto.js';
import { ReservaMapper } from '../mappers/reserva.mapper.js';
import {
  ReservaPriceAssembler,
  ParametrosEspacioEnsamblaje,
} from '../domain/decorator/reserva-price.assembler.js';
import { QrTokenUtil } from '../utils/qr-token.util.js';
import { EspaciosRealtimeService } from '../../realtime/services/espacios-realtime.service.js';
import { EspacioMapper } from '../../estacionamientos/mappers/espacio.mapper.js';
import { ReservaTarifaPolicy } from '../domain/reserva-tarifa.policy.js';
import { randomUUID } from 'node:crypto';
import { validarIngreso } from '../domain/reserva-horario.policy.js';

@Injectable()
export class CrearReservaAction {
  constructor(
    private readonly reservaRepo: ReservaRepository,
    private readonly prisma: PrismaService,
    private readonly espaciosRealtimeService: EspaciosRealtimeService,
  ) {}

  async execute(
    user: { id?: string; userId?: string; role?: string; roleName?: string },
    dto: CrearReservaDto,
  ): Promise<BoletaReservaResponseDto> {
    const role = user.roleName || user.role;
    const userId = user.userId || user.id;

    if (!userId) {
      throw new ForbiddenException('Usuario no autenticado o ID no identificado');
    }

    // Regla 1: Solo roles DRIVER y PARKING_OPERATOR pueden registrar boletas de reserva
    if (role !== 'DRIVER' && role !== 'PARKING_OPERATOR') {
      throw new ForbiddenException(
        'Solo los usuarios con rol Conductor (DRIVER) u Operador de Parqueo (PARKING_OPERATOR) pueden registrar reservas',
      );
    }

    // Determinar clienteId y operadorId
    let clienteId = userId;
    let operadorId: string | undefined = undefined;

    if (role === 'PARKING_OPERATOR') {
      operadorId = userId;
      if (!dto.clienteId) {
        throw new BadRequestException(
          'Para reservas registradas por un operador, debe especificarse el clienteId del conductor atendido',
        );
      }
      clienteId = dto.clienteId;
    }

    // Validar existencia del estacionamiento y catálogos de tarifas/extras
    const estacionamiento = await this.prisma.estacionamiento.findUnique({
      where: { id: dto.estacionamientoId },
      include: {
        tarifas: { where: { estado: 'ACTIVO' } },
        horarios: { include: { horario: true } },
        serviciosExtras: { where: { activo: true } },
      },
    });

    if (!estacionamiento) {
      throw new NotFoundException(
        `El estacionamiento con ID "${dto.estacionamientoId}" no existe`,
      );
    }

    // Si es operador, validar que pertenezca a este estacionamiento
    if (estacionamiento.estado !== 'APROBADO') {
      throw new BadRequestException('Solo se puede reservar en un parqueo aprobado.');
    }
    if (role === 'PARKING_OPERATOR') {
      const operadorUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { estacionamientoId: true },
      });
      if (operadorUser?.estacionamientoId !== dto.estacionamientoId) {
        throw new ForbiddenException(
          'No tienes permisos para registrar reservas en un estacionamiento distinto al tuyo asignado',
        );
      }
    }

    // Validar cliente
    const clienteUser = await this.prisma.user.findUnique({
      where: { id: clienteId },
      include: { role: true },
    });
    if (!clienteUser) {
      throw new NotFoundException(`El cliente con ID "${clienteId}" no existe`);
    }

    // Validar espacios e intervalos
    const vehiculosIds = [...new Set(dto.espacios.flatMap(item => item.vehiculoId ? [item.vehiculoId] : []))];
    if (vehiculosIds.length) {
      const propios = await this.prisma.vehiculo.count({ where: { id: { in: vehiculosIds }, propietarioId: clienteId } });
      if (propios !== vehiculosIds.length) throw new BadRequestException('Los vehículos seleccionados deben pertenecer al conductor de la reserva.');
    }
    const ahora = new Date();
    const modalidad = ReservaTarifaPolicy.modalidad(dto.modalidad);
    const tarifa = ReservaTarifaPolicy.seleccionar(estacionamiento.tarifas, modalidad);
    const tarifaId = tarifa.id;

    const espaciosDb = await this.prisma.espacio.findMany({
      where: {
        id: { in: dto.espacios.map((e) => e.espacioId) },
        nivel: { estacionamientoId: dto.estacionamientoId },
      },
    });

    if (espaciosDb.length !== dto.espacios.length) {
      throw new BadRequestException(
        'Uno o más espacios no existen o no pertenecen a este estacionamiento',
      );
    }

    const espaciosMap = new Map(espaciosDb.map((e) => [e.id, e]));
    if (espaciosDb.some(espacio => espacio.estado === 'MANTENIMIENTO' || espacio.estado === 'OCUPADO')) {
      throw new ConflictException('Una plaza está ocupada o en mantenimiento. Selecciona otra plaza.');
    }
    const extrasMap = new Map(
      estacionamiento.serviciosExtras.map((s) => [s.id, s]),
    );

    // Validaciones de fechas y armado de parámetros para Decorator
    const espaciosEnsamblaje: ParametrosEspacioEnsamblaje[] = [];
    const detallesPersistencia: Array<{
      espacioId: string;
      vehiculoId?: string;
      tarifaId?: string;
      inicioReserva: Date;
      finReserva: Date;
      precioUnitarioAplicado: number;
      subtotal: number;
      serviciosExtras?: Array<{
        servicioExtraId: string;
        cantidad: number;
        precioUnitarioAplicado: number;
        subtotal: number;
      }>;
    }> = [];

    for (const espDto of dto.espacios) {
      const espacioDb = espaciosMap.get(espDto.espacioId)!;
      const inicio = new Date(espDto.inicioReserva);
      const fin = new Date(espDto.finReserva);

      if (isNaN(inicio.getTime()) || isNaN(fin.getTime())) {
        throw new BadRequestException(
          `Fechas inválidas para el espacio "${espacioDb.codigoEspacio}"`,
        );
      }

      if (inicio >= fin) {
        throw new BadRequestException(
          `La fecha de inicio debe ser anterior a la fecha de fin en el espacio "${espacioDb.codigoEspacio}"`,
        );
      }
      if (fin <= ahora) throw new BadRequestException('El período de reserva ya terminó. Selecciona fechas vigentes.');
      validarIngreso(estacionamiento.horarios.map(h=>h.horario),inicio,ahora);

      // Duración en horas con fracción
      const duracionMs = fin.getTime() - inicio.getTime();
      const duracionHoras = ReservaTarifaPolicy.duracion(duracionMs / (1000 * 60 * 60), modalidad);

      // Chequeo de colisión en intervalo [inicio, fin) para este espacio
      const colisiones = await this.reservaRepo.verificarColisionEspacios(
        [espacioDb.id],
        inicio,
        fin,
      );

      if (colisiones.length > 0) {
        throw new ConflictException(
          `El espacio "${espacioDb.codigoEspacio}" ya se encuentra reservado en el horario solicitado (conflicto con reserva ${colisiones[0].conflictoCon})`,
        );
      }

      // Validar extras de este espacio
      const extrasValidados = (espDto.serviciosExtras || []).map((extDto) => {
        const extraDb = extrasMap.get(extDto.servicioExtraId);
        if (!extraDb) {
          throw new BadRequestException(
            `El servicio extra "${extDto.servicioExtraId}" no está disponible o activo en este parqueo`,
          );
        }
        return {
          servicioExtraId: extraDb.id,
          nombre: extraDb.nombre,
          precioUnitario: extraDb.precio,
          cantidad: extDto.cantidad ?? 1,
        };
      });

      espaciosEnsamblaje.push({
        espacioId: espacioDb.id,
        codigoEspacio: espacioDb.codigoEspacio,
        precioBaseUnitario: tarifa.monto,
        duracionHoras,
        modalidad,
        extras: extrasValidados,
      });
    }

    // Cálculo centralizado con el patrón Decorator (GoF)
    const desgloseBoleta = ReservaPriceAssembler.calcularBoleta(espaciosEnsamblaje);

    // Preparar snapshots históricos para la persistencia
    for (let i = 0; i < dto.espacios.length; i++) {
      const espDto = dto.espacios[i];
      const desgloseEsp = desgloseBoleta.detallesEspacios[i];

      detallesPersistencia.push({
        espacioId: espDto.espacioId,
        vehiculoId: espDto.vehiculoId,
        tarifaId,
        inicioReserva: new Date(espDto.inicioReserva),
        finReserva: new Date(espDto.finReserva),
        precioUnitarioAplicado: desgloseEsp.precioBaseUnitario,
        subtotal: desgloseEsp.subtotalTotalEspacio,
        serviciosExtras: desgloseEsp.serviciosExtras.map((ext) => ({
          servicioExtraId: ext.servicioExtraId,
          cantidad: ext.cantidad,
          precioUnitarioAplicado: ext.precioUnitario,
          subtotal: ext.subtotal,
        })),
      });
    }

    // Generar código de reserva y QR token según el método de pago
    const añoActual = ahora.getFullYear();
    const correlativo = randomUUID();
    const codigoReserva = `TKT-${añoActual}-${correlativo}`;
    const metodoPago = dto.metodoPago || 'EFECTIVO';

    // Regla de Negocio:
    // Si es EFECTIVO: El QR identificador único de acceso se genera de inmediato para mostrar en garita.
    // Si es QR digital: El QR de acceso se mantiene protegido/bloqueado hasta que el pago digital sea verificado.
    let qrToken = '';
    if (metodoPago === 'EFECTIVO') {
      qrToken = QrTokenUtil.generarTokenAcceso({
        codigoReserva,
        clienteId,
        estacionamientoId: dto.estacionamientoId,
        metodoPago: 'EFECTIVO',
      });
    } else {
      qrToken = `PARKINGO:PROTECTED_PENDING_PAYMENT:${codigoReserva}`;
    }

    // Persistir de manera atómica
    const reservacionCreada = await this.reservaRepo.create({
      codigoReserva,
      qrToken,
      total: desgloseBoleta.totalGeneral,
      modalidad,
      estacionamientoId: dto.estacionamientoId,
      clienteId,
      operadorId,
      metodoPago,
      detalles: detallesPersistencia,
    });

    // Notificar por WebSocket la actualización del estado a RESERVADO en tiempo real
    for (const det of reservacionCreada.detalles) {
      if (det.espacioId) {
        try {
          const espacioActualizado = await this.prisma.espacio.findUnique({
            where: { id: det.espacioId },
            include: {
              nivel: {
                select: { codigo: true },
              },
            },
          });
          if (espacioActualizado) {
            const espacioDto = EspacioMapper.toResponseDto(espacioActualizado);
            this.espaciosRealtimeService.emitEspacioCambio(
              'UPDATED',
              dto.estacionamientoId,
              espacioDto,
            );
          }
        } catch (wsErr) {
          // La notificación realtime es asíncrona y no interrumpe el flujo principal
        }
      }
    }

    return ReservaMapper.toDto(reservacionCreada);
  }
}
