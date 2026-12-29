import type { AnalyticsSnapshot } from '../repositories/analytics.repository.js';
import type { GeneralAnalyticsResponseDto, KpiMetric } from '../dto/general-analytics-response.dto.js';

const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const unavailable = (title: string, sublabel: string, icon: string): KpiMetric => ({ title, value: null, availability: 'unavailable', sublabel, icon });
const metric = (title: string, value: number, sublabel: string, icon: string): KpiMetric => ({ title, value, availability: 'available', sublabel, icon });

export class GeneralAnalyticsMapper {
  static toResponse(snapshot: AnalyticsSnapshot, year: number, now: Date): GeneralAnalyticsResponseDto {
    const operationalSpaces = snapshot.publishedSpaces - snapshot.maintenanceSpaces;
    return {
      generatedAt: now.toISOString(), timeZone: 'America/La_Paz',
      kpis: {
        totalUsuarios: metric('Usuarios Totales', snapshot.totalUsers, `Usuarios no eliminados; ${snapshot.drivers} conductores`, 'fa-solid fa-users'),
        adminsParqueo: metric('Admins de Parqueo', snapshot.parkingAdmins, 'Cuentas PARKING_ADMIN no eliminadas', 'fa-solid fa-user-gear'),
        parqueosActivos: metric('Parqueos Activos', snapshot.approvedParkings, 'Estacionamientos aprobados', 'fa-solid fa-square-parking'),
        plazasPublicadas: metric('Plazas Publicadas', snapshot.publishedSpaces, 'Espacios de parqueos aprobados; incluye mantenimiento', 'fa-solid fa-border-all'),
        reservasRealizadas: metric('Reservas Realizadas', snapshot.reservations, `Histórico total; incluye ${snapshot.cancelledReservations} canceladas`, 'fa-solid fa-receipt'),
        ingresosComisiones: unavailable('Ingresos Comisiones', 'No hay registros de comisiones de la plataforma; los pagos de reservas no equivalen a comisiones.', 'fa-solid fa-wallet'),
        tarifaServicio: unavailable('Tarifa de Servicio', 'No hay cargos de servicio de la plataforma registrados por separado.', 'fa-solid fa-hand-holding-dollar'),
        planesContratados: unavailable('Planes Contratados', 'No existe un registro de suscripciones contratadas.', 'fa-solid fa-gem'),
      },
      chartData: { year, points: months.map((month,index) => ({ month, ingresosComisiones: null, transacciones: snapshot.monthlyReservations.find(item=>item.month===index+1)?.count ?? 0 })) },
      networkInfo: {
        networkName: 'ParkinGo',
        ocupacionGlobal: operationalSpaces > 0 ? Number((snapshot.occupiedSpaces / operationalSpaces * 100).toFixed(1)) : null,
        sla: null, sistemaOperativoVersion: null,
      },
    };
  }
}
