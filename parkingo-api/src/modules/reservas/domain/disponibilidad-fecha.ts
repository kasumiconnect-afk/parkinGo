import { BadRequestException } from '@nestjs/common';

export function disponibilidadDay(fecha: string): { inicio: Date; fin: Date } {
  const inicio = new Date(`${fecha}T00:00:00-04:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    !Number.isFinite(inicio.getTime()) ||
    new Date(inicio.getTime() - 4 * 3600000).toISOString().slice(0, 10) !==
      fecha
  ) {
    throw new BadRequestException(
      'Selecciona una fecha válida en formato YYYY-MM-DD.',
    );
  }
  return { inicio, fin: new Date(inicio.getTime() + 86400000) };
}
