import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import type { UploadedPhotoFile } from '../actions/registrar-estacionamiento.action.js';

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const BACKGROUND_MAX_BYTES = 15 * 1024 * 1024;
export const MAX_PHOTOS_PER_REQUEST = 10;
export const PHOTO_UPLOAD_LIMITS = {
  limits: {
    fileSize: PHOTO_MAX_BYTES,
    files: MAX_PHOTOS_PER_REQUEST,
    fields: 30,
    fieldSize: 1024 * 1024,
    parts: 40,
  },
};
export const BACKGROUND_UPLOAD_LIMITS = {
  limits: {
    fileSize: BACKGROUND_MAX_BYTES,
    files: 1,
    fields: 5,
    fieldSize: 1024,
    parts: 6,
  },
};

@Injectable()
export class ImageUploadService {
  async preparePhotos(
    files: UploadedPhotoFile[],
  ): Promise<UploadedPhotoFile[]> {
    if (files.length > MAX_PHOTOS_PER_REQUEST)
      throw new BadRequestException(
        'Solo se permiten 10 fotografías por solicitud.',
      );
    const validated: UploadedPhotoFile[] = [];
    // Validar el lote completo antes de persistir archivos o registros.
    for (const file of files)
      validated.push(await this.prepare(file, PHOTO_MAX_BYTES, 25_000_000));
    return validated;
  }
  async prepareBackground(file: UploadedPhotoFile): Promise<UploadedPhotoFile> {
    return this.prepare(file, BACKGROUND_MAX_BYTES, 40_000_000);
  }
  private async prepare(
    file: UploadedPhotoFile,
    maxBytes: number,
    maxPixels: number,
  ): Promise<UploadedPhotoFile> {
    const message =
      'Imagen inválida. Usa PNG, JPG o WebP sin animación, dentro de los límites de tamaño y resolución.';
    if (!file) throw new BadRequestException(message);
    const ext = path.extname(file.originalname ?? '').toLowerCase();
    const declared =
      file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
    const formats: Record<
      string,
      { format: 'png' | 'jpeg' | 'webp'; mime: string }
    > = {
      '.png': { format: 'png', mime: 'image/png' },
      '.jpg': { format: 'jpeg', mime: 'image/jpeg' },
      '.jpeg': { format: 'jpeg', mime: 'image/jpeg' },
      '.webp': { format: 'webp', mime: 'image/webp' },
    };
    const expected = formats[ext];
    if (!expected || declared !== expected.mime)
      throw new BadRequestException(message);
    let input: Buffer;
    try {
      if (file.buffer) input = file.buffer;
      else if (file.path) {
        const stat = await fs.stat(file.path);
        if (!stat.isFile() || stat.size > maxBytes) throw new Error('size');
        input = await fs.readFile(file.path);
      } else throw new Error('empty');
      if (!input.length || input.length > maxBytes) throw new Error('size');
      const signatureMatches = expected.format === 'png'
        ? input.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        : expected.format === 'jpeg'
          ? input.length >= 3 && input[0] === 255 && input[1] === 216 && input[2] === 255
          : input.subarray(0, 4).toString('ascii') === 'RIFF' && input.subarray(8, 12).toString('ascii') === 'WEBP';
      if (!signatureMatches) throw new Error('signature');
      const image = sharp(input, {
        failOn: 'warning',
        limitInputPixels: maxPixels,
      });
      const metadata = await image.metadata();
      if (
        metadata.format !== expected.format ||
        !metadata.width ||
        !metadata.height ||
        metadata.width > 10000 ||
        metadata.height > 10000 ||
        (metadata.pages ?? 1) > 1
      )
        throw new Error('format');
      // Decodificación completa y recodificación: elimina EXIF/metadatos y datos anexados.
      const buffer = await image
        .rotate()
        .toFormat(expected.format)
        .timeout({ seconds: 10 })
        .toBuffer();
      if (!buffer.length || buffer.length > maxBytes)
        throw new Error('output size');
      const extension = expected.format === 'jpeg' ? 'jpg' : expected.format;
      return {
        originalname: randomUUID() + '.' + extension,
        mimetype: expected.mime,
        buffer,
      };
    } catch {
      throw new BadRequestException(
        message +
          ` Máximo ${maxBytes / 1024 / 1024} MB, ${maxPixels / 1_000_000} megapíxeles y 10000 píxeles por lado.`,
      );
    }
  }
}
