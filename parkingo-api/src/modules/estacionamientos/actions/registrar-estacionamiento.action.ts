import { EstacionamientoRepository } from '../repositories/estacionamiento.repository.js';
import {
  cleanParkingName,
  DUPLICATE_PARKING_NAME,
} from '../utils/parking-name.policy.js';
import { ConflictException } from '@nestjs/common';
import { ImageUploadService } from '../services/image-upload.service.js';
import { Injectable } from '@nestjs/common';
import { RegistrarEstacionamientoDto } from '../dto/registrar-estacionamiento.dto.js';
import { EstacionamientoResponseDto } from '../dto/estacionamiento-response.dto.js';
import { EstacionamientoProvisioningContext } from '../strategies/estacionamiento-provisioning.context.js';

export interface UploadedPhotoFile {
  originalname: string;
  buffer?: Buffer;
  path?: string;
  mimetype?: string;
}

@Injectable()
export class RegistrarEstacionamientoAction {
  constructor(
    private readonly repository: EstacionamientoRepository,
    private readonly images: ImageUploadService,
    private readonly provisioningContext: EstacionamientoProvisioningContext,
  ) {}

  async execute(
    dto: RegistrarEstacionamientoDto,
    files: UploadedPhotoFile[],
    userId: string,
    providedTenantId?: string,
    roleName?: string,
  ): Promise<EstacionamientoResponseDto> {
    dto = { ...dto, nombre: cleanParkingName(dto.nombre) };
    if (await this.repository.existsNombre(dto.nombre))
      throw new ConflictException(DUPLICATE_PARKING_NAME);
    files = await this.images.preparePhotos(files);
    const strategy = this.provisioningContext.getStrategy(roleName);
    return strategy.provision({
      dto,
      files,
      userId,
      providedTenantId,
      roleName,
    });
  }
}
