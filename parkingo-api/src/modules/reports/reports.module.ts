// src/modules/reports/reports.module.ts
import { Module } from '@nestjs/common';
import { ReportsController } from './controllers/reports.controller.js';
import { GetGeneralAnalyticsAction } from './actions/get-general-analytics.action.js';
import { AnalyticsRepository } from './repositories/analytics.repository.js';
import { PrismaAnalyticsRepository } from './repositories/prisma-analytics.repository.js';
import { PrismaModule } from '../../database/prisma/prisma.module.js';
import { GetOperatorReportAction } from './actions/get-operator-report.action.js';
import { OperatorReportRepository } from './repositories/operator-report.repository.js';
import { PrismaOperatorReportRepository } from './repositories/prisma-operator-report.repository.js';

@Module({
    imports: [PrismaModule],
    controllers: [ReportsController],
    providers: [GetGeneralAnalyticsAction, GetOperatorReportAction, {provide:OperatorReportRepository,useClass:PrismaOperatorReportRepository}, { provide: AnalyticsRepository, useClass: PrismaAnalyticsRepository }],
    exports: [GetGeneralAnalyticsAction],
})
export class ReportsModule {}
