// src/modules/auth/actions/setup-two-factor-auth.action.ts
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { TotpService } from '../services/totp.service.js';

const ADMIN_2FA_ROLES = new Set(['SUPER_ADMIN', 'GENERAL_ADMIN']);

@Injectable()
export class SetupTwoFactorAuthAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly totpService: TotpService,
    ) {}

    async execute(userId: string) {
        const user = await this.usuarioRepository.findById(userId);
        const roleName = (user.role?.name ?? '').toUpperCase();

        if (!ADMIN_2FA_ROLES.has(roleName)) {
            throw new ForbiddenException(
                'La configuración de segundo factor (2FA) está reservada para cuentas administrativas.',
            );
        }

        if (user.twoFactorEnabled) {
            throw new BadRequestException(
                'El segundo factor (2FA) ya está habilitado en esta cuenta.',
            );
        }

        const plainSecret = this.totpService.generateSecret();
        const encryptedSecret = this.totpService.encryptSecret(plainSecret);

        await this.usuarioRepository.update(user.id, {
            twoFactorSecret: encryptedSecret,
            twoFactorEnabled: false,
        });

        const otpAuthUrl = this.totpService.buildOtpAuthUrl(user.email, plainSecret);
        const qrCodeDataUrl = await this.totpService.generateQrDataUrl(otpAuthUrl);

        return {
            success: true,
            message:
                'Escanea el código QR con tu aplicación autenticadora y confirma la activación con un código de 6 dígitos.',
            data: {
                secret: plainSecret,
                otpAuthUrl,
                qrCodeDataUrl,
            },
        };
    }
}
