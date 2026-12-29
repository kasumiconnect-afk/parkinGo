// src/modules/admin/domain/AdminAnalytics.ts

export interface KpiItem {
    title: string;
    value: string | number | null;
    availability: 'available' | 'unavailable';
    sublabel: string;
    icon: string;
    change?: string;
    isPositive?: boolean;
}

export interface MonthlyDataPoint {
    month: string;
    ingresosComisiones: number | null;
    transacciones: number;
}

export interface AdminAnalytics {
    generatedAt: string;
    timeZone: 'America/La_Paz';
    kpis: {
        totalUsuarios: KpiItem;
        adminsParqueo: KpiItem;
        parqueosActivos: KpiItem;
        plazasPublicadas: KpiItem;
        reservasRealizadas: KpiItem;
        ingresosComisiones: KpiItem;
        tarifaServicio: KpiItem;
        planesContratados: KpiItem;
    };
    chartData: {
        year: number;
        points: MonthlyDataPoint[];
    };
    networkInfo: {
        networkName: string;
        ocupacionGlobal: number | null;
        sla: string | null;
        sistemaOperativoVersion: string | null;
    };
}

export interface AnalyticsRepository {
    getGeneralAnalytics(year?: number): Promise<AdminAnalytics>;
}
