import { BACKEND_URL } from '../../../../core/api/parkingoApi';
import type { Parking, ParkingRateMode } from '../../domain/models/Parking';

export interface PublicParkingDto {
  id: string;
  nombre: string;
  direccion: string;
  latitud: number;
  longitud: number;
  fotos: string[];
  totalEspacios: number;
  espaciosDisponibles: number;
  horarios: { dia: string; horaInicio: string; horaCierre: string }[];
  tarifas: { modalidad: ParkingRateMode; monto: number }[];
}

export class ParkingMapper {
  static toDomain(dto: PublicParkingDto): Parking {
    const firstPhoto = dto.fotos[0];
    let imageUrl: string | null = null;
    if (firstPhoto) {
      try {
        const url = new URL(firstPhoto, `${BACKEND_URL.replace(/\/$/, '')}/`);
        if (url.protocol === 'http:' || url.protocol === 'https:') imageUrl = url.href;
      } catch { /* Las fotos invalidas usan la presentacion alternativa. */ }
    }
    return {
      id: dto.id, name: dto.nombre, address: dto.direccion,
      latitude: dto.latitud, longitude: dto.longitud, imageUrl,
      photos: dto.fotos.flatMap(photo => { try { const url = new URL(photo, `${BACKEND_URL.replace(/\/$/, '')}/`); return url.protocol === 'http:' || url.protocol === 'https:' ? [url.href] : []; } catch { return []; } }),
      totalSpaces: dto.totalEspacios, availableSpaces: dto.espaciosDisponibles,
      rates: dto.tarifas.map((rate) => ({ mode: rate.modalidad, amount: rate.monto })),
      schedules: dto.horarios.map((schedule) => ({ day: schedule.dia, opens: schedule.horaInicio, closes: schedule.horaCierre })),
    };
  }
}
