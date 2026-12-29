import { parkingoApi } from "../../../core/api/parkingoApi";
import type {
  AvailabilityCalendar,
  AvailabilityRepository,
} from "../domain/Disponibilidad";
export class HttpAvailabilityRepository implements AvailabilityRepository {
  async getCalendar(
    parkingId: string,
    date: string,
  ): Promise<AvailabilityCalendar> {
    const { data } = await parkingoApi.get<AvailabilityCalendar>(
      `/reservas/estacionamiento/${parkingId}/disponibilidad`,
      { params: { fecha: date } },
    );
    if (
      !data ||
      !Array.isArray(data.plazas) ||
      data.fecha !== date ||
      data.estacionamiento?.id !== parkingId
    ) {
      throw new Error(
        "No se recibió un calendario válido. Actualiza la información.",
      );
    }
    return data;
  }
}
export const availabilityRepository = new HttpAvailabilityRepository();
