import { formatKpiValue } from '../../domain/analyticsPresentation';
import './GeneralReports.css';
// src/modules/admin/presentation/components/KpiCardsGrid.tsx
import type { AdminAnalytics } from '../../domain/AdminAnalytics';

interface KpiCardsGridProps {
    data?: AdminAnalytics;
    loading?: boolean;
}

export const KpiCardsGrid = ({ data, loading }: KpiCardsGridProps) => {
    if (loading) {
        return (
            <>
                <div className="kpi-grid admin-report-kpis">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="card kpi-card" style={{ minHeight: '145px', opacity: 0.6 }}></div>
                    ))}
                </div>
                <div className="kpi-grid admin-report-kpis">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="card kpi-card" style={{ minHeight: '145px', opacity: 0.6 }}></div>
                    ))}
                </div>
            </>
        );
    }

    const kpis = data?.kpis;

    return (
        <>
            {/* KPI Cards Grid - Fila 1 (4 métricas globales) */}
            <div className="kpi-grid admin-report-kpis">
                {/* 1. Usuarios Totales */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--accent-blue)' }}>
                    <div className="kpi-header">
                        <span>Usuarios Totales</span>
                        <div className="kpi-icon" style={{ background: 'rgba(37,99,235,0.1)', color: 'var(--accent-blue)' }}>
                            <i className="fa-solid fa-users"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className="kpi-value" id="kpi-total-users">
                            {formatKpiValue(kpis?.totalUsuarios)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.totalUsuarios?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 2. Admins de Parqueo */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--primary-color, #006D36)' }}>
                    <div className="kpi-header">
                        <span>Admins de Parqueo</span>
                        <div className="kpi-icon" style={{ background: 'var(--accent-emerald-light)', color: 'var(--primary-color, #006D36)' }}>
                            <i className="fa-solid fa-user-gear"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className="kpi-value" id="kpi-parking-admins">
                            {formatKpiValue(kpis?.adminsParqueo)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.adminsParqueo?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 3. Parqueos Activos */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--accent-emerald)' }}>
                    <div className="kpi-header">
                        <span>Parqueos Activos</span>
                        <div className="kpi-icon" style={{ background: 'var(--accent-emerald-light)', color: 'var(--accent-emerald)' }}>
                            <i className="fa-solid fa-square-parking"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className="kpi-value" id="kpi-active-parkings">
                            {formatKpiValue(kpis?.parqueosActivos)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.parqueosActivos?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 4. Plazas Publicadas */}
                <div className="card kpi-card" style={{ borderLeftColor: '#D97706' }}>
                    <div className="kpi-header">
                        <span>Plazas Publicadas</span>
                        <div className="kpi-icon" style={{ background: 'rgba(217,119,6,0.1)', color: '#D97706' }}>
                            <i className="fa-solid fa-border-all"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className="kpi-value" id="kpi-total-slots">
                            {formatKpiValue(kpis?.plazasPublicadas)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.plazasPublicadas?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>
            </div>

            {/* KPI Cards Grid - Fila 2 (4 métricas financieras y transaccionales) */}
            <div className="kpi-grid admin-report-kpis">
                {/* 5. Reservas Realizadas */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--accent-amber, #F59E0B)' }}>
                    <div className="kpi-header">
                        <span>Reservas Realizadas</span>
                        <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--accent-amber, #F59E0B)' }}>
                            <i className="fa-solid fa-receipt"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className="kpi-value" id="kpi-transactions">
                            {formatKpiValue(kpis?.reservasRealizadas)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.reservasRealizadas?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 6. Ingresos Comisiones */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--accent-emerald)' }}>
                    <div className="kpi-header">
                        <span>Ingresos Comisiones</span>
                        <div className="kpi-icon" style={{ background: 'var(--accent-emerald-light)', color: 'var(--accent-emerald)' }}>
                            <i className="fa-solid fa-wallet"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className={`kpi-value ${kpis?.ingresosComisiones?.availability === 'unavailable' ? 'unavailable' : ''}`} id="kpi-revenue">
                            {formatKpiValue(kpis?.ingresosComisiones)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.ingresosComisiones?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 7. Tarifa de Servicio */}
                <div className="card kpi-card" style={{ borderLeftColor: 'var(--accent-blue)' }}>
                    <div className="kpi-header">
                        <span>Tarifa de Servicio</span>
                        <div className="kpi-icon" style={{ background: 'rgba(37,99,235,0.1)', color: 'var(--accent-blue)' }}>
                            <i className="fa-solid fa-hand-holding-dollar"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className={`kpi-value ${kpis?.tarifaServicio?.availability === 'unavailable' ? 'unavailable' : ''}`} id="kpi-service-fees">
                            {formatKpiValue(kpis?.tarifaServicio)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.tarifaServicio?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>

                {/* 8. Planes Contratados */}
                <div className="card kpi-card" style={{ borderLeftColor: '#8B5CF6' }}>
                    <div className="kpi-header">
                        <span>Planes Contratados</span>
                        <div className="kpi-icon" style={{ background: 'rgba(139,92,246,0.1)', color: '#8B5CF6' }}>
                            <i className="fa-solid fa-gem"></i>
                        </div>
                    </div>
                    <div className="kpi-body">
                        <div className={`kpi-value ${kpis?.planesContratados?.availability === 'unavailable' ? 'unavailable' : ''}`} id="kpi-plans-breakdown">
                            {formatKpiValue(kpis?.planesContratados)}
                        </div>
                        <div className="kpi-subtext">
                            {kpis?.planesContratados?.sublabel ?? 'Información no disponible'}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};
