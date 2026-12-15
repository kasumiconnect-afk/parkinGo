import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { GetEstacionamientoAsignadoAction } from '../actions/get-estacionamiento-asignado.action.js';

@ApiTags('Estacionamientos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('estacionamientos/operador')
export class OperadorEstacionamientoController {
  constructor(private readonly action: GetEstacionamientoAsignadoAction) {}

  @Get('asignado')
  @Roles('PARKING_OPERATOR')
  @ApiOperation({ summary: 'Consultar el parqueo asignado al operador autenticado' })
  getAsignado(@CurrentUser() user: { userId: string }) {
    return this.action.execute(user.userId);
  }
}
