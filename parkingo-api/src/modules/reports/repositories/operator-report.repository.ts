import type { OperatorReport } from '../dto/operator-report.dto.js';
export abstract class OperatorReportRepository {
  abstract list(ownerId: string | null, period: 'today'|'week'|'month'): Promise<OperatorReport[]>;
}
