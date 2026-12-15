import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetCalificacionesPublicasAction } from '../actions/get-calificaciones-publicas.action.js';
import { CalificacionesPublicasResponseDto } from '../dto/calificaciones-publicas-response.dto.js';

@ApiTags('Calificaciones')
@Controller('public/estacionamientos')
export class PublicCalificacionesController {
  constructor(private readonly action: GetCalificacionesPublicasAction) {}
  @Get(':id/calificaciones')
  @ApiOperation({ summary: 'Consultar reseñas públicas de un parqueo aprobado' })
  @ApiResponse({ status: 200, type: CalificacionesPublicasResponseDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<CalificacionesPublicasResponseDto> { return this.action.execute(id); }
}
