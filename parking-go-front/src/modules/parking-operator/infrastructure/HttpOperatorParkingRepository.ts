import { parkingoApi } from '../../../core/api/parkingoApi';
import type { OperatorParking, OperatorParkingRepository } from '../domain/OperatorParking';

class HttpOperatorParkingRepository implements OperatorParkingRepository {
  async getAssignedParking(): Promise<OperatorParking | null> {
    const response = await parkingoApi.get<OperatorParking | null>('/estacionamientos/operador/asignado');
    return response.data;
  }
}

export const operatorParkingRepository = new HttpOperatorParkingRepository();
