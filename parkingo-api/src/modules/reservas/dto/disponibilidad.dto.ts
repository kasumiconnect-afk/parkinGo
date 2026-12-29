import { IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DisponibilidadQueryDto {
  @ApiProperty({
    description: 'Fecha local de Bolivia en formato YYYY-MM-DD',
    example: '2026-12-19',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha debe tener formato YYYY-MM-DD.',
  })
  fecha!: string;
}
export interface IntervaloDisponibilidadDto {
  id: string;
  reservaId: string;
  codigoReserva: string;
  estadoReserva: string;
  estadoDetalle: string;
  modalidad: string;
  inicioReserva: string;
  finReserva: string;
  entradaReal: string | null;
  salidaReal: string | null;
  clienteNombre: string;
  vehiculoPlaca: string | null;
}
export interface PlazaDisponibilidadDto {
  id: string;
  codigo: string;
  nivelId: string;
  nivelCodigo: string;
  estadoActual: string;
  tipo: string;
  modalidad: string;
  intervalos: IntervaloDisponibilidadDto[];
}
export interface DisponibilidadResponseDto {
  fecha: string;
  inicio: string;
  fin: string;
  consultadoEn: string;
  estacionamiento: { id: string; nombre: string };
  plazas: PlazaDisponibilidadDto[];
}
