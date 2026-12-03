// src/modules/auth/actions/disable-two-factor-auth.action.ts
import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { DisableTwoFactorDto } from '../dto/disable-two-factor.dto.js';
import { TotpService } from '../services/totp.service.js';

const ADMIN_2FA_ROLES = new Set(['SUPER_ADMIN', 'GENERAL_ADMIN']);

@Injectable()
export class DisableTwoFactorAuthAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly totpService: TotpService,
    ) {}

    async execute(userId: string, dto: DisableTwoFactorDto) {
        const user = await this.usuarioRepository.findById(userId);
        const roleName = (user.role?.name ?? '').toUpperCase();

        if (!ADMIN_2FA_ROLES.has(roleName)) {
            throw new ForbiddenException(
                'La gestión de segundo factor (2FA) está reservada para cuentas administrativas.',
            );
        }

        if (!user.twoFactorEnabled || !user.twoFactorSecret) {
            throw new BadRequestException('El segundo factor (2FA) no se encuentra habilitado.');
        }

        if (!user.password) {
            throw new UnauthorizedException('Credenciales inválidas.');
        }

        const isPasswordValid = await bcrypt.compare(dto.password, user.password);
        if (!isPasswordValid) {
            throw new UnauthorizedException('La contraseña actual es incorrecta.');
        }

        const plainSecret = this.totpService.decryptSecret(user.twoFactorSecret);
        const isCodeValid = this.totpService.verifyCode(plainSecret, dto.code);
        if (!isCodeValid) {
            throw new BadRequestException('Código TOTP inválido o expirado.');
        }

        await this.usuarioRepository.update(user.id, {
            twoFactorEnabled: false,
            twoFactorSecret: null,
        });

        return {
            success: true,
            message: 'Segundo factor de autenticación (2FA) deshabilitado exitosamente.',
            data: {
                twoFactorEnabled: false,
            },
        };
    }
}
