// src/modules/admin/presentation/components/AnalyticsChartCard.tsx
import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { MonthlyDataPoint } from '../../domain/AdminAnalytics';
import type { AnalyticsRange } from '../../domain/analyticsPresentation';

interface AnalyticsChartCardProps {
    points: MonthlyDataPoint[];
    year: number;
    currentYear: number;
    range: AnalyticsRange;
    onRangeChange: (range: AnalyticsRange) => void;
    onYearChange: (year: number) => void;
}

export const AnalyticsChartCard = ({ points, year, currentYear, range, onRangeChange, onYearChange }: AnalyticsChartCardProps) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartInstanceRef = useRef<Chart | null>(null);
    const data = points;

    useEffect(() => {
        if (!canvasRef.current) return;

        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        // Limpiar instancia previa si existe
        if (chartInstanceRef.current) {
            chartInstanceRef.current.destroy();
            chartInstanceRef.current = null;
        }

        const gradientIncome = ctx.createLinearGradient(0, 0, 0, 300);
        gradientIncome.addColorStop(0, 'rgba(0, 109, 54, 0.25)');
        gradientIncome.addColorStop(1, 'rgba(0, 109, 54, 0.0)');

        const gradientTx = ctx.createLinearGradient(0, 0, 0, 300);
        gradientTx.addColorStop(0, 'rgba(37, 99, 235, 0.2)');
        gradientTx.addColorStop(1, 'rgba(37, 99, 235, 0.0)');

        chartInstanceRef.current = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.map((d) => d.month),
                datasets: [
                    {
                        label: 'Ingresos Comisiones (Bs.) — No disponible',
                        data: data.map((d) => d.ingresosComisiones),
                        borderColor: '#006D36',
                        backgroundColor: gradientIncome,
                        borderWidth: 3,
                        fill: true,
                        tension: 0.3,
                        yAxisID: 'y',
                    },
                    {
                        label: 'Total Transacciones',
                        data: data.map((d) => d.transacciones),
                        borderColor: '#2563EB',
                        backgroundColor: gradientTx,
                        borderWidth: 2,
                        borderDash: [4, 4],
                        fill: false,
                        tension: 0.3,
                        yAxisID: 'y1',
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        labels: {
                            color: '#66736B',
                            font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 },
                        },
                    },
                    tooltip: {
                        backgroundColor: '#17211B',
                        titleColor: '#FFFFFF',
                        bodyColor: '#DDE3DE',
                        borderColor: '#006D36',
                        borderWidth: 1,
                        padding: 12,
                        displayColors: true,
                    },
                },
                scales: {
                    x: {
                        grid: { color: '#E2E8F0' },
                        ticks: { color: '#66736B', font: { family: 'Plus Jakarta Sans' } },
                    },
                    y: {
                        beginAtZero: true,
                        type: 'linear',
                        display: data.some(point => point.ingresosComisiones != null),
                        position: 'left',
                        grid: { color: '#E2E8F0' },
                        ticks: {
                            color: '#006D36',
                            font: { family: 'Plus Jakarta Sans' },
                            callback: (value) => 'Bs. ' + Number(value).toLocaleString('es-BO'),
                        },
                    },
                    y1: {
                        beginAtZero: true,
                        type: 'linear',
                        display: true,
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: {
                            precision: 0,
                            color: '#2563EB',
                            font: { family: 'Plus Jakarta Sans' },
                            callback: (value) => Number(value).toLocaleString(),
                        },
                    },
                },
            },
        });

        return () => {
            if (chartInstanceRef.current) {
                chartInstanceRef.current.destroy();
                chartInstanceRef.current = null;
            }
        };
    }, [data]);

    return (
        <div className="card chart-container-card">
            <div className="chart-header">
                <div>
                    <h3>Ingresos Mensuales vs Transacciones</h3>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        Transacciones: reservas registradas por mes, incluidas las canceladas. Los ingresos por comisiones no están disponibles.
                    </p>
                </div>
                <div className="admin-report-controls">
                <select className="form-select" aria-label="Año del gráfico" value={year} onChange={event => onYearChange(Number(event.target.value))}>
                    {Array.from({ length: currentYear - 2000 + 1 }, (_,index) => currentYear - index).map(value => <option key={value} value={value}>{value}</option>)}
                </select>
                <select
                    aria-label="Período del gráfico"
                    className="form-select"
                    style={{ width: 'auto' }}
                    value={range}
                    onChange={(e) => { if(e.target.value === 'year' || e.target.value === 'last6') onRangeChange(e.target.value); }}
                >
                    <option value="year">Año {year} (Global)</option>
                    <option value="last6">Últimos 6 meses del año seleccionado</option>
                </select>
                </div>
            </div>
            <div className="chart-wrapper">
                <canvas ref={canvasRef} id="incomeChart" role="img" aria-label={`Ingresos Mensuales vs Transacciones de ${year}; comisiones no disponibles`}></canvas>
            </div>
            <p style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Los meses sin reservas muestran 0. No se estiman comisiones a partir de los pagos de los parqueos.</p>
            <details className="admin-report-chart-data"><summary>Ver datos del gráfico</summary><table aria-label="Datos mensuales del reporte"><thead><tr><th>Mes</th><th>Ingresos Comisiones (Bs.)</th><th>Total Transacciones</th></tr></thead><tbody>{points.map(point => <tr key={point.month}><th scope="row">{point.month}</th><td>{point.ingresosComisiones ?? 'No disponible'}</td><td>{point.transacciones}</td></tr>)}</tbody></table></details>
        </div>
    );
};
