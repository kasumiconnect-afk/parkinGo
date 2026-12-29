import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { DocumentedPartnerStrategy } from './documented-partner.strategy.js';
import type { VerificationDocumentRepository } from '../../repositories/verification-document.repository.js';
import type { RegisterAuthDto } from '../../dto/register-auth.dto.js';
import type { UploadedDocumentFile } from './user-verification-strategy.interface.js';

const strategy = new DocumentedPartnerStrategy({} as VerificationDocumentRepository);
const dto = {} as RegisterAuthDto;
function file(overrides: Partial<UploadedDocumentFile> = {}): UploadedDocumentFile {
  const buffer = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
  return { originalname: 'documento.pdf', mimetype: 'application/pdf', size: buffer.length, buffer, ...overrides };
}
describe('Documento de registro del propietario', () => {
  it('acepta extensión, MIME y marcas PDF coherentes', () => {
    expect(() => strategy.validateRequirements(dto, file())).not.toThrow();
    expect(() => strategy.validateRequirements(dto, file({ originalname: 'Documento.PDF' }))).not.toThrow();
  });
  it('exige documento', () => {
    expect(() => strategy.validateRequirements(dto)).toThrow(BadRequestException);
  });
  it.each([
    { mimetype: 'text/plain' },
    { originalname: 'documento.txt' },
    { buffer: Buffer.from('texto plano renombrado pdf') },
    { buffer: Buffer.from('%PDF-1.4\narchivo incompleto') },
    { buffer: undefined },
    { size: 10 * 1024 * 1024 + 1 },
    { buffer: Buffer.alloc(10 * 1024 * 1024 + 1), size: 10 },
  ])('rechaza documento incoherente o demasiado grande %#', overrides => {
    expect(() => strategy.validateRequirements(dto, file(overrides))).toThrow(BadRequestException);
  });
});
