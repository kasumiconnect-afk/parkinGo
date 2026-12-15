import { ApiProperty } from '@nestjs/swagger';
import { ModalidadTarifa } from '@prisma/client';
import { HorarioAtencionDto } from './catalogo-estacionamiento-response.dto.js';

export class TarifaPublicaDto {
  @ApiProperty({ description: 'Modalidad de una tarifa activa', enum: ModalidadTarifa })
  modalidad: ModalidadTarifa;

  @ApiProperty({ description: 'Importe en bolivianos', example: 5 })
  monto: number;
}

export class CatalogoPublicoResponseDto {
  @ApiProperty({ description: 'Identificador del estacionamiento aprobado' })
  id: string;

  @ApiProperty({ description: 'Nombre comercial del estacionamiento' })
  nombre: string;

  @ApiProperty({ description: 'Direccion publica del estacionamiento' })
  direccion: string;

  @ApiProperty({ description: 'Latitud de la ubicacion', example: -17.7833 })
  latitud: number;

  @ApiProperty({ description: 'Longitud de la ubicacion', example: -63.188 })
  longitud: number;

  @ApiProperty({ description: 'Fotos publicas registradas', type: [String] })
  fotos: string[];

  @ApiProperty({ description: 'Cantidad de plazas registradas', example: 6 })
  totalEspacios: number;

  @ApiProperty({ description: 'Plazas DISPONIBLE al consultar', example: 4 })
  espaciosDisponibles: number;

  @ApiProperty({ description: 'Horarios registrados', type: [HorarioAtencionDto] })
  horarios: HorarioAtencionDto[];

  @ApiProperty({ description: 'Tarifas activas', type: [TarifaPublicaDto] })
  tarifas: TarifaPublicaDto[];
}
