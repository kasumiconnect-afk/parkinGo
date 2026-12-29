export interface AnalyticsSnapshot {
  totalUsers: number;
  parkingAdmins: number;
  drivers: number;
  approvedParkings: number;
  publishedSpaces: number;
  occupiedSpaces: number;
  maintenanceSpaces: number;
  reservations: number;
  cancelledReservations: number;
  monthlyReservations: Array<{ month: number; count: number }>;
}

export abstract class AnalyticsRepository {
  abstract getSnapshot(year: number): Promise<AnalyticsSnapshot>;
}
