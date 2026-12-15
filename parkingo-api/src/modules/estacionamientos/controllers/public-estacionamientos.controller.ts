import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ListarCatalogoPublicoAction } from '../actions/listar-catalogo-publico.action.js';
import { CatalogoPublicoResponseDto } from '../dto/catalogo-publico-response.dto.js';

@ApiTags('Catalogo publico')
@Controller('public/estacionamientos')
export class PublicEstacionamientosController {
  constructor(private readonly listarCatalogoPublicoAction: ListarCatalogoPublicoAction) {}

  @ApiOperation({
    summary: 'Consultar parqueos aprobados sin iniciar sesion',
    description: 'Publica ubicacion, fotos, horarios, tarifas activas y cantidades de plazas. No incluye propietarios, documentos ni identificadores internos de plazas o tenants.',
  })
  @ApiResponse({ status: 200, description: 'Catalogo publico, posiblemente vacio.', type: [CatalogoPublicoResponseDto] })
  @ApiResponse({ status: 429, description: 'Limite de consultas excedido.' })
  @Header('Cache-Control', 'no-store')
  @Get()
  listar(): Promise<CatalogoPublicoResponseDto[]> {
    return this.listarCatalogoPublicoAction.execute();
  }
}
