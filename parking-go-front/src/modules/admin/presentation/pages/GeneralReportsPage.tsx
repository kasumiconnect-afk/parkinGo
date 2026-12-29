// src/modules/admin/presentation/pages/GeneralReportsPage.tsx
import { useMemo, useState } from 'react';
import { useGeneralAnalytics } from '../../application/useGeneralAnalytics';
import { selectChartPoints, type AnalyticsRange } from '../../domain/analyticsPresentation';
import { downloadGeneralAnalytics } from '../../application/downloadGeneralAnalytics';
import { KpiCardsGrid } from '../components/KpiCardsGrid';
import { AnalyticsChartCard } from '../components/AnalyticsChartCard';

export const GeneralReportsPage = () => {
    const [year, setYear] = useState(() => new Date(Date.now() - 4 * 60 * 60 * 1000).getUTCFullYear());
    const [range, setRange] = useState<AnalyticsRange>('year');
    const report = useGeneralAnalytics(year);
    const analytics = report.data;
    const loading = report.isPending;
    const points = useMemo(() => analytics ? selectChartPoints(analytics, range) : [], [analytics, range]);
    const [exportModalOpen, setExportModalOpen] = useState(false);
    const [exportType, setExportType] = useState('Indicadores generales de la plataforma');
    const [exportFormat, setExportFormat] = useState('Valores Separados por Comas (.csv)');
    const [exportError, setExportError] = useState('');

    const handleExportSubmit = () => {
        if (!analytics || report.isFetching || report.isError) return;
        try { downloadGeneralAnalytics(analytics, range); setExportError(''); setExportModalOpen(false); }
        catch { setExportError('No se pudo generar el archivo. Intenta nuevamente.'); }
    };

    return (
        <section id="view-reportes" className="dashboard-view active">
            {/* Header de la Vista */}
            <div className="view-header">
                <div className="view-header-title">
                    <h2>Visión General Analítica</h2>
                    <p>Métricas consolidadas de rendimiento financiero, reservas y transacciones de la plataforma.</p>
                </div>

                <div className="view-actions">
                    <button className="btn btn-secondary" disabled={!analytics || report.isFetching || report.isError} onClick={() => { setExportError(''); setExportModalOpen(true); }}>
                        <i className="fa-solid fa-file-export"></i> Exportar Reporte
                    </button>
                    <button className="btn btn-secondary" disabled={report.isFetching} onClick={() => void report.refetch()}>Actualizar reporte</button>
                </div>
            </div>

            {loading && <p role="status">Consultando indicadores reales…</p>}
            {report.isError && <div role="alert"><p>No se pudo consultar el reporte.{analytics ? ' Se conserva la última consulta correcta.' : ''}</p><button className="btn btn-secondary" onClick={() => void report.refetch()}>Reintentar reporte</button></div>}
            {analytics && <p style={{ color: 'var(--text-muted)', fontSize: '.8rem', marginBottom: '1rem' }}>Indicadores acumulados a la fecha de consulta; el año y período seleccionados corresponden al gráfico. Consulta: {new Date(analytics.generatedAt).toLocaleString('es-BO', { timeZone: analytics.timeZone })} (Bolivia). Ocupación global: {analytics.networkInfo.ocupacionGlobal == null ? 'No disponible' : `${analytics.networkInfo.ocupacionGlobal}%`} de las plazas operativas de parqueos aprobados, excluyendo mantenimiento.</p>}
            {(loading || analytics) && <KpiCardsGrid data={analytics} loading={loading} />}

            {/* Gráfico Analítico Interactivo Chart.js */}
            {analytics && <AnalyticsChartCard points={points} year={analytics.chartData.year} currentYear={new Date(new Date(analytics.generatedAt).getTime() - 4 * 60 * 60 * 1000).getUTCFullYear()} range={range} onRangeChange={setRange} onYearChange={setYear} />}

            {/* Modal Exportar Reporte */}
            {exportModalOpen && (
                <div className="modal-backdrop open active" role="dialog" aria-modal="true" aria-labelledby="report-export-title">
                    <div className="modal-box">
                        <div className="modal-header">
                            <h3 id="report-export-title">Exportar Reportes Enterprise</h3>
                            <button className="modal-close-btn" onClick={() => setExportModalOpen(false)}>
                                &times;
                            </button>
                        </div>
                        <div className="modal-body" style={{ padding: '1.25rem' }}>
                            <div className="form-group" style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                                    Tipo de Datos a Exportar
                                </label>
                                <select
                                    aria-label="Tipo de datos a exportar"
                                    className="form-select"
                                    style={{ width: '100%' }}
                                    value={exportType}
                                    onChange={(e) => setExportType(e.target.value)}
                                >
                                    <option>Indicadores generales de la plataforma</option>
                                    <option disabled>Consolidado de Comisiones e Ingresos</option>
                                    <option disabled>Directorio de Empresas y Dueños</option>
                                    <option disabled>Bitácora de Eventos de Seguridad (Audit Log)</option>
                                </select>
                                <p style={{ fontSize: '.8rem' }}>Se exportan las ocho tarjetas y el período del gráfico mostrado. Los datos sin registros figuran como «No disponible». Las demás exportaciones todavía no están disponibles.</p>
                            </div>
                            <div className="form-group">
                                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--text-main)' }}>
                                    Formato de Salida
                                </label>
                                <select
                                    aria-label="Formato de salida"
                                    className="form-select"
                                    style={{ width: '100%' }}
                                    value={exportFormat}
                                    onChange={(e) => setExportFormat(e.target.value)}
                                >
                                    <option disabled>Archivo Excel (.xlsx)</option>
                                    <option disabled>Documento PDF (.pdf)</option>
                                    <option>Valores Separados por Comas (.csv)</option>
                                </select>
                            </div>
                        </div>
                        {exportError && <p role="alert">{exportError}</p>}
                        <div className="modal-footer" style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setExportModalOpen(false)}>
                                Cancelar
                            </button>
                            <button type="button" className="btn btn-primary" disabled={report.isFetching || report.isError} onClick={handleExportSubmit}>
                                Generar y Descargar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};
export default GeneralReportsPage;
