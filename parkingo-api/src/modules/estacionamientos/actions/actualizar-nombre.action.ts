import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstacionamientoRepository } from '../repositories/estacionamiento.repository.js';
import { EstacionamientoMapper } from '../mappers/estacionamiento.mapper.js';
import { cleanParkingName } from '../utils/parking-name.policy.js';
@Injectable()
export class ActualizarNombreAction {
  constructor(private readonly repository: EstacionamientoRepository) {}
  async execute(id: string, nombre: string, userId: string) {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException('Parqueo no encontrado.');
    if (row.tenant.usuarioId !== userId)
      throw new ForbiddenException(
        'Solo el propietario puede cambiar el nombre de este parqueo.',
      );
    const updated = await this.repository.actualizarNombre(
      id,
      cleanParkingName(nombre),
    );
    return EstacionamientoMapper.toResponseDto(updated);
  }
}
