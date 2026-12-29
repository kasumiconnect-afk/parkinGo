import type { AdminAnalytics } from '../domain/AdminAnalytics';
import { generalAnalyticsCsv, type AnalyticsRange } from '../domain/analyticsPresentation';

export function downloadGeneralAnalytics(report: AdminAnalytics, range: AnalyticsRange): void {
  const url = URL.createObjectURL(new Blob([generalAnalyticsCsv(report, range)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `parkingo-reporte-general-${report.chartData.year}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
