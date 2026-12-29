import { IsIn, IsOptional } from 'class-validator';
export class OperatorReportQueryDto {
  @IsOptional() @IsIn(['today','week','month']) period?: 'today'|'week'|'month' = 'today';
}
export interface OperatorReport {
  operatorId: string; operatorName: string; period: 'today'|'week'|'month'; branchName: string;
  operationsCount: number; totalTickets: number; totalRevenue: number;
  averageHandlingSeconds: null; shiftHoursCompleted: null; incidentsReported: null;
}
