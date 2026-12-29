import type { AdminAnalytics, KpiItem } from './AdminAnalytics';

export type AnalyticsRange = 'year' | 'last6';
const numbers = new Intl.NumberFormat('es-BO');
export function formatKpiValue(metric?: KpiItem): string {
  if (!metric || metric.availability === 'unavailable' || metric.value == null) return 'No disponible';
  return typeof metric.value === 'number' ? numbers.format(metric.value) : metric.value;
}
export function selectChartPoints(report: AdminAnalytics, range: AnalyticsRange) {
  if (range === 'year') return report.chartData.points;
  const today = new Date(new Date(report.generatedAt).getTime() - 4 * 60 * 60 * 1000);
  const end = report.chartData.year === today.getUTCFullYear() ? today.getUTCMonth() + 1 : 12;
  return report.chartData.points.slice(Math.max(0, end - 6), end);
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function generalAnalyticsCsv(report: AdminAnalytics, range: AnalyticsRange): string {
  const rows: Array<Array<string | number>> = [
    ['ParkinGo - Reporte general'], ['Consultado', report.generatedAt], ['Zona horaria', report.timeZone],
    ['Indicadores acumulados a la fecha de consulta'], ['Indicador', 'Valor', 'Detalle'],
    ...Object.values(report.kpis).map(metric => [metric.title, metric.availability === 'available' && metric.value != null ? metric.value : 'No disponible', metric.sublabel]),
    [], [`Gráfico del año ${report.chartData.year}`, range === 'year' ? 'Año completo' : 'Hasta seis meses del año seleccionado'],
    ['Mes', 'Ingresos Comisiones (Bs.)', 'Total Transacciones (reservas registradas)'],
    ...selectChartPoints(report, range).map(point => [point.month, point.ingresosComisiones ?? 'No disponible', point.transacciones]),
  ];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n');
}
