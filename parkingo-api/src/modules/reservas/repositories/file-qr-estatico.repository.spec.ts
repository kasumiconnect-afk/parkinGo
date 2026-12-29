import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFile, realpath } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import path from 'node:path';
import { FileQrEstaticoRepository } from './file-qr-estatico.repository.js';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn(), realpath: vi.fn() }));
const item = {
  imagenUrl: '/uploads/payment_qr/test.jpeg',
  banco: 'Banco prueba',
  titular: 'Titular prueba',
  validoHasta: '2099-12-21T04:00:00Z',
};
const repository = () =>
  new FileQrEstaticoRepository(
    new ConfigService({ STATIC_PAYMENT_QR_CONFIG_PATH: 'config-private.json' }),
  );
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(realpath).mockImplementation(async (value) => String(value));
});
describe('Configuración de QR estático por parqueo', () => {
  it('no usa un QR global por defecto para otros parqueos', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ parking: item }));
    expect(await repository().findByEstacionamiento('other')).toBeNull();
  });
  it('sin configuración no habilita QR', async () => {
    expect(
      await new FileQrEstaticoRepository(
        new ConfigService(),
      ).findByEstacionamiento('parking'),
    ).toBeNull();
  });
  it('lee imagen y metadatos del parqueo configurado', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ parking: item }));
    expect(await repository().findByEstacionamiento('parking')).toEqual(item);
  });
  it.each([
    'https://otro.example/qr.jpeg',
    '/uploads/verification_documents/private.jpeg',
    '/uploads/payment_qr/../private.jpeg',
  ])('rechaza una ruta no autorizada %s', async (imagenUrl) => {
    vi.mocked(readFile).mockResolvedValue(
      JSON.stringify({ parking: { ...item, imagenUrl } }),
    );
    await expect(repository().findByEstacionamiento('parking')).rejects.toThrow(
      'No se pudo cargar',
    );
  });
  it('rechaza enlaces simbólicos fuera de la carpeta de imágenes', async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ parking: item }));
    vi.mocked(realpath)
      .mockResolvedValueOnce(path.resolve('uploads/payment_qr'))
      .mockResolvedValueOnce(
        path.resolve('uploads/verification_documents/private.jpeg'),
      );
    await expect(repository().findByEstacionamiento('parking')).rejects.toThrow(
      'No se pudo cargar',
    );
  });
  it('configuración dañada o archivo ausente produce un error claro', async () => {
    vi.mocked(readFile).mockResolvedValue('{invalid');
    await expect(repository().findByEstacionamiento('parking')).rejects.toThrow(
      'No se pudo cargar',
    );
    vi.mocked(readFile).mockRejectedValue(new Error('ENOENT'));
    await expect(repository().findByEstacionamiento('parking')).rejects.toThrow(
      'No se pudo cargar',
    );
  });
});
