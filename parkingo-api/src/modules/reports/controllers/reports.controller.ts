// src/modules/reports/controllers/reports.controller.ts
import { Controller, Get, HttpCode, HttpStatus, UseGuards, Query, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { GetOperatorReportAction } from '../actions/get-operator-report.action.js';
import { OperatorReportQueryDto } from '../dto/operator-report.dto.js';
import { GeneralAnalyticsQueryDto } from '../dto/general-analytics-query.dto.js';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { GetGeneralAnalyticsAction } from '../actions/get-general-analytics.action.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';

@ApiTags('Reportes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class ReportsController {
    constructor(private readonly getGeneralAnalyticsAction: GetGeneralAnalyticsAction, private readonly operatorReport:GetOperatorReportAction) { }

    @Get('operators') @Roles('PARKING_ADMIN','GENERAL_ADMIN','SUPER_ADMIN')
    operators(@CurrentUser() user:{userId:string;roleName:string},@Query() query:OperatorReportQueryDto){return this.operatorReport.execute(user,query.period??'today');}

    @Get('operators/:id') @Roles('PARKING_ADMIN','GENERAL_ADMIN','SUPER_ADMIN')
    operator(@Param('id',ParseUUIDPipe) id:string,@CurrentUser() user:{userId:string;roleName:string},@Query() query:OperatorReportQueryDto){return this.operatorReport.execute(user,query.period??'today',id);}

    @ApiOperation({
        summary: 'Obtener métricas y KPIs generales de la plataforma',
        description: 'Retorna KPIs consolidados, series mensuales y estado del sistema. Exclusivo para SUPER_ADMIN y GENERAL_ADMIN.',
    })
    @ApiResponse({ status: 200, description: 'Métricas analíticas obtenidas exitosamente.' })
    @ApiResponse({ status: 401, description: 'No autenticado o token JWT inválido.' })
    @ApiResponse({ status: 403, description: 'Acceso denegado. Exclusivo para SUPER_ADMIN y GENERAL_ADMIN.' })
    @Roles('SUPER_ADMIN', 'GENERAL_ADMIN')
    @Get('general')
    @HttpCode(HttpStatus.OK)
    async getGeneralAnalytics(@Query() query: GeneralAnalyticsQueryDto) {
        const analytics = await this.getGeneralAnalyticsAction.execute(query.year);
        return {
            success: true,
            message: 'Métricas analíticas obtenidas exitosamente',
            data: analytics,
        };
    }
}
