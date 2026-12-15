import { Injectable, NotFoundException } from '@nestjs/common';
import { CalificacionRepository } from '../repositories/calificacion.repository.js';
import { EstacionamientoRepository } from '../../estacionamientos/repositories/estacionamiento.repository.js';
import { CalificacionPublicaMapper } from '../mappers/calificacion-publica.mapper.js';
import { CalificacionesPublicasResponseDto } from '../dto/calificaciones-publicas-response.dto.js';

@Injectable()
export class GetCalificacionesPublicasAction {
  constructor(private readonly reviews: CalificacionRepository, private readonly parkings: EstacionamientoRepository) {}
  async execute(parkingId: string): Promise<CalificacionesPublicasResponseDto> {
    const parking = await this.parkings.findById(parkingId);
    if (!parking || parking.estado !== 'APROBADO') throw new NotFoundException('Parqueo no disponible');
    return CalificacionPublicaMapper.toResponse(await this.reviews.findByEstacionamientoId(parkingId));
  }
}
