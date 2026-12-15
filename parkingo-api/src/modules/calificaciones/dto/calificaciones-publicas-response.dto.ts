export class ResenaPublicaDto {
  id!: string;
  puntaje!: number;
  comentario!: string;
  autor!: string;
  fechaCreado!: string;
}
export class CalificacionesPublicasResponseDto {
  promedio!: number;
  total!: number;
  items!: ResenaPublicaDto[];
}
