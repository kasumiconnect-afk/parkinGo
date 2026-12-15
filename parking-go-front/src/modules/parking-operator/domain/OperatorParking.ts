export interface OperatorParking {
  id: string;
  nombre: string;
  direccion: string;
}

export interface OperatorParkingRepository {
  getAssignedParking(): Promise<OperatorParking | null>;
}
