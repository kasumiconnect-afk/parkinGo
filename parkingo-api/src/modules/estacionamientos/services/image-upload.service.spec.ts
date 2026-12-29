import { describe, it, expect } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { ImageUploadService, PHOTO_MAX_BYTES } from './image-upload.service.js';
const service = new ImageUploadService();
async function image(format: 'png' | 'jpeg' | 'webp' = 'png') {
  return sharp({
    create: { width: 8, height: 8, channels: 3, background: '#00aa55' },
  })
    .toFormat(format)
    .toBuffer();
}
describe('Validación y normalización real de imágenes', () => {
  it.each(['png', 'jpeg', 'webp'] as const)(
    'decodifica %s y genera nombre y extensión seguros',
    async (format) => {
      const output = await service.preparePhotos([
        {
          originalname: '../../private.' + (format === 'jpeg' ? 'JPG' : format),
          mimetype: 'image/' + format,
          buffer: await image(format),
        },
      ]);
      expect(output[0].originalname).toMatch(/^[a-f0-9-]+\.(jpg|png|webp)$/);
      expect((await sharp(output[0].buffer).metadata()).format).toBe(format);
    },
  );
  it('rechaza texto con MIME y extensión PNG falsificados', async () => {
    await expect(
      service.preparePhotos([
        {
          originalname: 'fake.png',
          mimetype: 'image/png',
          buffer: Buffer.from('plain text'),
        },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('rechaza firma PNG sin datos de imagen', async () => {
    await expect(
      service.preparePhotos([
        {
          originalname: 'fake.png',
          mimetype: 'image/png',
          buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        },
      ]),
    ).rejects.toThrow();
  });
  it('rechaza SVG, incluido SVG renombrado PNG', async () => {
    for (const [name, mime] of [
      ['active.svg', 'image/svg+xml'],
      ['active.png', 'image/png'],
    ])
      await expect(
        service.prepareBackground({
          originalname: name,
          mimetype: mime,
          buffer: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
          ),
        }),
      ).rejects.toThrow();
  });
  it('exige concordancia entre extensión, MIME y formato decodificado', async () => {
    const buffer = await image();
    for (const [name, mime] of [
      ['fake.jpg', 'image/jpeg'],
      ['fake.png', 'text/html'],
      ['fake.html', 'image/png'],
    ])
      await expect(
        service.preparePhotos([{ originalname: name, mimetype: mime, buffer }]),
      ).rejects.toThrow();
  });
  it('rechaza vacío y exceso de tamaño real aunque no se declare tamaño', async () => {
    for (const buffer of [Buffer.alloc(0), Buffer.alloc(PHOTO_MAX_BYTES + 1)])
      await expect(
        service.preparePhotos([
          { originalname: 'fake.png', mimetype: 'image/png', buffer },
        ]),
      ).rejects.toThrow();
  });
  it('limita el lote a diez archivos', async () => {
    await expect(
      service.preparePhotos(
        Array.from({ length: 11 }, () => ({ originalname: 'x.png' })),
      ),
    ).rejects.toThrow('10');
  });
  it('no conserva datos anexados al archivo original', async () => {
    const output = await service.preparePhotos([
      {
        originalname: 'photo.png',
        mimetype: 'image/png',
        buffer: Buffer.concat([
          await image(),
          Buffer.from('<script>payload</script>'),
        ]),
      },
    ]);
    expect(output[0].buffer!.includes(Buffer.from('payload'))).toBe(false);
  });
  it('rechaza imágenes corruptas aunque tengan metadatos legibles', async () => {
    const original = await image('jpeg');
    await expect(
      service.prepareBackground({
        originalname: 'truncated.jpg',
        mimetype: 'image/jpeg',
        buffer: original.subarray(0, original.length - 30),
      }),
    ).rejects.toThrow();
  });
  it('rechaza dimensiones excesivas antes de persistir', async () => {
    const buffer = await sharp({
      create: { width: 10001, height: 1, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    await expect(
      service.prepareBackground({
        originalname: 'wide.png',
        mimetype: 'image/png',
        buffer,
      }),
    ).rejects.toThrow();
  });
  it('el lote completo debe validar antes de devolver archivos preparados', async () => {
    await expect(
      service.preparePhotos([
        {
          originalname: 'valid.png',
          mimetype: 'image/png',
          buffer: await image(),
        },
        {
          originalname: 'fake.png',
          mimetype: 'image/png',
          buffer: Buffer.from('invalid'),
        },
      ]),
    ).rejects.toThrow();
  });
});
