// src/modules/auth/actions/enable-two-factor-auth.action.ts
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { EnableTwoFactorDto } from '../dto/enable-two-factor.dto.js';
import { TotpService } from '../services/totp.service.js';

const ADMIN_2FA_ROLES = new Set(['SUPER_ADMIN', 'GENERAL_ADMIN']);

@Injectable()
export class EnableTwoFactorAuthAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly totpService: TotpService,
    ) {}

    async execute(userId: string, dto: EnableTwoFactorDto) {
        const user = await this.usuarioRepository.findById(userId);
        const roleName = (user.role?.name ?? '').toUpperCase();

        if (!ADMIN_2FA_ROLES.has(roleName)) {
            throw new ForbiddenException(
                'La activación de segundo factor (2FA) está reservada para cuentas administrativas.',
            );
        }

        if (user.twoFactorEnabled) {
            throw new BadRequestException('El segundo factor (2FA) ya se encuentra habilitado.');
        }

        if (!user.twoFactorSecret) {
            throw new BadRequestException(
                'Primero debes generar tu secreto en POST /api/auth/2fa/setup antes de activar 2FA.',
            );
        }

        const plainSecret = this.totpService.decryptSecret(user.twoFactorSecret);
        const isValid = this.totpService.verifyCode(plainSecret, dto.code);

        if (!isValid) {
            throw new BadRequestException('Código TOTP inválido o expirado.');
        }

        await this.usuarioRepository.update(user.id, { twoFactorEnabled: true });

        return {
            success: true,
            message: 'Segundo factor de autenticación (2FA) habilitado exitosamente.',
            data: {
                twoFactorEnabled: true,
            },
        };
    }
}
