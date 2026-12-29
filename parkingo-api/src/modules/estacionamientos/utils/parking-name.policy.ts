import { BadRequestException } from '@nestjs/common';
export function cleanParkingName(value: string): string {
  const name = value.trim().replace(/\s+/gu, ' ');
  if (name.length < 3)
    throw new BadRequestException(
      'El nombre debe tener al menos 3 caracteres, sin contar espacios sobrantes.',
    );
  return name;
}
export function parkingNameKey(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLowerCase();
}
export const DUPLICATE_PARKING_NAME =
  'Ya existe un parqueo con ese nombre o uno equivalente. Elige otro nombre para distinguirlo.';
