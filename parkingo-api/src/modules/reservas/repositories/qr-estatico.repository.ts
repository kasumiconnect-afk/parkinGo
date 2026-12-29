export interface QrEstatico {
  imagenUrl: string;
  banco: string;
  titular: string;
  validoHasta: string;
}
export abstract class QrEstaticoRepository {
  abstract findByEstacionamiento(id: string): Promise<QrEstatico | null>;
}
