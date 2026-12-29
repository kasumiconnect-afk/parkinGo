import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import {
  QrEstaticoRepository,
  type QrEstatico,
} from './qr-estatico.repository.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class FileQrEstaticoRepository implements QrEstaticoRepository {
  constructor(private readonly config: ConfigService) {}
  async findByEstacionamiento(id: string): Promise<QrEstatico | null> {
    const file = this.config.get<string>('STATIC_PAYMENT_QR_CONFIG_PATH');
    if (!file) return null;
    try {
      const text = await readFile(path.resolve(file), 'utf8');
      if (text.length > 65_536)
        throw new Error('Configuración demasiado grande');
      const parsed: unknown = JSON.parse(text);
      if (!record(parsed)) throw new Error('Configuración inválida');
      const item = parsed[id];
      if (item === undefined) return null;
      if (
        !record(item) ||
        typeof item.imagenUrl !== 'string' ||
        typeof item.banco !== 'string' ||
        typeof item.titular !== 'string' ||
        typeof item.validoHasta !== 'string'
      )
        throw new Error('QR incompleto');
      if (
        !/^\/uploads\/payment_qr\/[a-zA-Z0-9_-]+\.(jpeg|jpg|png)$/.test(
          item.imagenUrl,
        ) ||
        !item.banco.trim() ||
        !item.titular.trim() ||
        !Number.isFinite(Date.parse(item.validoHasta))
      )
        throw new Error('QR inválido');
      const root = await realpath(path.resolve('uploads/payment_qr'));
      const image = await realpath(path.resolve('.' + item.imagenUrl));
      const relative = path.relative(root, image);
      if (relative.startsWith('..') || path.isAbsolute(relative))
        throw new Error('Imagen fuera del directorio de QR');
      return {
        imagenUrl: item.imagenUrl,
        banco: item.banco,
        titular: item.titular,
        validoHasta: item.validoHasta,
      };
    } catch {
      throw new ServiceUnavailableException(
        'No se pudo cargar el QR bancario de este parqueo. Consulta al operador.',
      );
    }
  }
}
