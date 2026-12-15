import { Injectable } from '@nestjs/common';
import { CatalogoPublicoResponseDto } from '../dto/catalogo-publico-response.dto.js';
import { EstacionamientoRepository } from '../repositories/estacionamiento.repository.js';
import { CatalogoPublicoMapper } from '../mappers/catalogo-publico.mapper.js';

@Injectable()
export class ListarCatalogoPublicoAction {
  constructor(private readonly estacionamientoRepository: EstacionamientoRepository) {}

  async execute(): Promise<CatalogoPublicoResponseDto[]> {
    const records = await this.estacionamientoRepository.findCatalogo();
    return records.filter((record) => record.estado === 'APROBADO')
      .map(CatalogoPublicoMapper.toResponseDto);
  }
}
