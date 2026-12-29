import { afterEach, describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetGeneralAnalyticsAction } from './get-general-analytics.action.js';
import { AnalyticsRepository, type AnalyticsSnapshot } from '../repositories/analytics.repository.js';
import { GeneralAnalyticsQueryDto } from '../dto/general-analytics-query.dto.js';

const empty: AnalyticsSnapshot = { totalUsers: 0, parkingAdmins: 0, drivers: 0, approvedParkings: 0, publishedSpaces: 0, occupiedSpaces: 0, maintenanceSpaces: 0, reservations: 0, cancelledReservations: 0, monthlyReservations: [] };
function setup(snapshot: AnalyticsSnapshot = empty) {
  const repository = { getSnapshot: vi.fn().mockResolvedValue(snapshot) };
  return { repository, action: new GetGeneralAnalyticsAction(repository as unknown as AnalyticsRepository) };
}
afterEach(() => vi.useRealTimers());

describe('Reporte general con datos reales', () => {
  it('conserva los ocho indicadores y distingue cero de información no disponible', async () => {
    const { action } = setup();
    const result = await action.execute(2026);
    expect(Object.keys(result.kpis)).toHaveLength(8);
    for (const key of ['totalUsuarios','adminsParqueo','parqueosActivos','plazasPublicadas','reservasRealizadas'] as const) {
      expect(result.kpis[key].value).toBe(0);
      expect(result.kpis[key].availability).toBe('available');
    }
    for (const key of ['ingresosComisiones','tarifaServicio','planesContratados'] as const) {
      expect(result.kpis[key].value).toBeNull();
      expect(result.kpis[key].availability).toBe('unavailable');
    }
    expect(result.chartData.points).toHaveLength(12);
    expect(result.chartData.points.every(point => point.transacciones === 0 && point.ingresosComisiones === null)).toBe(true);
    expect(result.networkInfo.ocupacionGlobal).toBeNull();
    expect(result.networkInfo.sla).toBeNull();
    expect(result.networkInfo.sistemaOperativoVersion).toBeNull();
  });

  it('no impone mínimos y rellena únicamente con cero los meses sin reservas', async () => {
    const { action } = setup({ ...empty, totalUsers: 6, parkingAdmins: 1, drivers: 3, approvedParkings: 2, publishedSpaces: 7, occupiedSpaces: 2, maintenanceSpaces: 2, reservations: 4, cancelledReservations: 1, monthlyReservations: [{ month: 1, count: 1 }, { month: 12, count: 3 }] });
    const result = await action.execute(2026);
    expect(result.kpis.totalUsuarios.value).toBe(6);
    expect(result.kpis.adminsParqueo.value).toBe(1);
    expect(result.kpis.parqueosActivos.value).toBe(2);
    expect(result.kpis.plazasPublicadas.value).toBe(7);
    expect(result.kpis.reservasRealizadas.value).toBe(4);
    expect(result.kpis.reservasRealizadas.sublabel).toContain('1 canceladas');
    expect(result.chartData.points.map(point => point.transacciones)).toEqual([1,0,0,0,0,0,0,0,0,0,0,3]);
    expect(result.networkInfo.ocupacionGlobal).toBe(40);
    expect(Object.values(result.kpis).every(metric => metric.change === undefined)).toBe(true);
  });

  it('el año por defecto respeta el cambio de año en Bolivia', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-01T02:00:00Z'));
    const { action, repository } = setup();
    expect((await action.execute()).chartData.year).toBe(2026);
    expect(repository.getSnapshot).toHaveBeenCalledWith(2026);
  });

  it('no oculta un error de PostgreSQL detrás de datos de demostración', async () => {
    const { action, repository } = setup();
    repository.getSnapshot.mockRejectedValue(new Error('DB no disponible'));
    await expect(action.execute(2026)).rejects.toThrow('DB no disponible');
  });

  it.each(['abc','2026.5','1999','2101',''])('rechaza año inválido %s', async year => {
    expect((await validate(plainToInstance(GeneralAnalyticsQueryDto,{ year }))).length).toBeGreaterThan(0);
  });
  it('acepta un año válido y el valor por defecto', async () => {
    expect(await validate(plainToInstance(GeneralAnalyticsQueryDto,{ year:'2025' }))).toHaveLength(0);
    expect(await validate(plainToInstance(GeneralAnalyticsQueryDto,{}))).toHaveLength(0);
  });
});
