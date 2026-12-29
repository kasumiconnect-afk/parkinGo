import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  DisponibilidadRepository,
  type DisponibilidadAccess,
} from '../repositories/disponibilidad.repository.js';
import type { DisponibilidadResponseDto } from '../dto/disponibilidad.dto.js';
import { disponibilidadDay } from '../domain/disponibilidad-fecha.js';

export interface DisponibilidadUser {
  id?: string;
  userId?: string;
  role?: string;
  roleName?: string;
}
@Injectable()
export class GetDisponibilidadAction {
  constructor(private readonly repository: DisponibilidadRepository) {}
  async execute(
    estacionamientoId: string,
    fecha: string,
    user: DisponibilidadUser,
  ): Promise<DisponibilidadResponseDto> {
    const userId = user.userId ?? user.id,
      role = user.roleName ?? user.role;
    if (
      !userId ||
      !role ||
      !['HOST', 'PARKING_ADMIN', 'PARKING_OPERATOR', 'SUPER_ADMIN'].includes(
        role,
      )
    ) {
      throw new ForbiddenException(
        'No tienes permiso para consultar el calendario de este parqueo.',
      );
    }
    const { inicio, fin } = disponibilidadDay(fecha);
    const access: DisponibilidadAccess =
      role === 'SUPER_ADMIN'
        ? { type: 'superadmin' }
        : { type: role === 'PARKING_OPERATOR' ? 'operator' : 'owner', userId };
    const result = await this.repository.read(
      estacionamientoId,
      access,
      inicio,
      fin,
    );
    if (!result)
      throw new ForbiddenException(
        'El parqueo no está disponible para tu cuenta o asignación.',
      );
    return {
      ...result,
      fecha,
      inicio: inicio.toISOString(),
      fin: fin.toISOString(),
      consultadoEn: new Date().toISOString(),
    };
  }
}
