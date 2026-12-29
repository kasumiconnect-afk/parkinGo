import { Injectable } from '@nestjs/common';
import { AnalyticsRepository } from '../repositories/analytics.repository.js';
import { GeneralAnalyticsMapper } from '../mappers/general-analytics.mapper.js';
import type { GeneralAnalyticsResponseDto } from '../dto/general-analytics-response.dto.js';

@Injectable()
export class GetGeneralAnalyticsAction {
    constructor(private readonly repository: AnalyticsRepository) {}

    async execute(requestedYear?: number): Promise<GeneralAnalyticsResponseDto> {
        const now = new Date();
        const year = requestedYear ?? new Date(now.getTime() - 4 * 60 * 60 * 1000).getUTCFullYear();
        const snapshot = await this.repository.getSnapshot(year);
        return GeneralAnalyticsMapper.toResponse(snapshot, year, now);
    }
}
