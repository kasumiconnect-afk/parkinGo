export type ParkingRateMode = 'HORA' | 'DIA' | 'MES';

export interface Parking {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  imageUrl: string | null;
  photos: string[];
  totalSpaces: number;
  availableSpaces: number;
  rates: { mode: ParkingRateMode; amount: number }[];
  schedules: { day: string; opens: string; closes: string }[];
}
