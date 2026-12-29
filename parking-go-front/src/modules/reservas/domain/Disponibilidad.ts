import type { EstadoReserva } from "../../driver/domain/DriverBooking";
import type {
  EstadoEspacio,
  TipoEspacio,
} from "../../estacionamientos/domain/Espacio";
export interface CalendarInterval {
  id: string;
  reservaId: string;
  codigoReserva: string;
  estadoReserva: EstadoReserva;
  estadoDetalle: "ACTIVO" | "CANCELADO";
  modalidad: "HORA" | "DIA" | "MES";
  inicioReserva: string;
  finReserva: string;
  entradaReal: string | null;
  salidaReal: string | null;
  clienteNombre: string;
  vehiculoPlaca: string | null;
}
export interface CalendarSpace {
  id: string;
  codigo: string;
  nivelId: string;
  nivelCodigo: string;
  estadoActual: EstadoEspacio;
  tipo: TipoEspacio;
  modalidad: "HORA" | "DIA" | "MES";
  intervalos: CalendarInterval[];
}
export interface AvailabilityCalendar {
  fecha: string;
  inicio: string;
  fin: string;
  consultadoEn: string;
  estacionamiento: { id: string; nombre: string };
  plazas: CalendarSpace[];
}
export interface AvailabilityRepository {
  getCalendar(parkingId: string, date: string): Promise<AvailabilityCalendar>;
}
