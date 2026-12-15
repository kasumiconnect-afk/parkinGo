import { parkingoApi } from '../../../../core/api/parkingoApi';
import type { Parking } from '../../domain/models/Parking';
import type { ParkingRepository } from '../../domain/repositories/ParkingRepository';
import { ParkingMapper, type PublicParkingDto } from '../mappers/ParkingMapper';

export class HttpParkingRepository implements ParkingRepository {
  async getFeaturedParkings(): Promise<Parking[]> {
    const response = await parkingoApi.get<PublicParkingDto[]>('/public/estacionamientos');
    return response.data.map(ParkingMapper.toDomain);
  }
}
