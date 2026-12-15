import { Injectable } from '@nestjs/common';
import { EstacionamientoRepository } from '../repositories/estacionamiento.repository.js';

@Injectable()
export class GetEstacionamientoAsignadoAction {
  constructor(private readonly repository: EstacionamientoRepository) {}

  execute(userId: string): Promise<{ id: string; nombre: string; direccion: string } | null> {
    return this.repository.findAsignadoOperador(userId);
  }
}
