// src/modules/reports/dto/general-analytics-response.dto.ts

export interface KpiMetric {
    title: string;
    value: string | number | null;
    availability: 'available' | 'unavailable';
    sublabel: string;
    icon: string;
    change?: string;
    isPositive?: boolean;
}

export interface MonthlyChartPoint {
    month: string;
    ingresosComisiones: number | null;
    transacciones: number;
}

export interface GeneralAnalyticsResponseDto {
    generatedAt: string;
    timeZone: 'America/La_Paz';
    kpis: {
        totalUsuarios: KpiMetric;
        adminsParqueo: KpiMetric;
        parqueosActivos: KpiMetric;
        plazasPublicadas: KpiMetric;
        reservasRealizadas: KpiMetric;
        ingresosComisiones: KpiMetric;
        tarifaServicio: KpiMetric;
        planesContratados: KpiMetric;
    };
    chartData: {
        year: number;
        points: MonthlyChartPoint[];
    };
    networkInfo: {
        networkName: string;
        ocupacionGlobal: number | null;
        sla: string | null;
        sistemaOperativoVersion: string | null;
    };
}
