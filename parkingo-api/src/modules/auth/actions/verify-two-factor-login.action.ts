// src/modules/auth/actions/verify-two-factor-login.action.ts
import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { VerifyTwoFactorLoginDto } from '../dto/verify-two-factor-login.dto.js';
import { LoginLockoutService } from '../services/login-lockout.service.js';
import { TotpService } from '../services/totp.service.js';
import { passwordVersion } from '../utils/password-version.util.js';

interface TwoFactorChallengePayload {
    sub: string;
    email?: string;
    roleId?: string;
    roleName?: string;
    scope?: string;
    passwordVersion?: string;
}

@Injectable()
export class VerifyTwoFactorLoginAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly jwtService: JwtService,
        private readonly totpService: TotpService,
        private readonly loginLockoutService: LoginLockoutService,
    ) {}

    async execute(dto: VerifyTwoFactorLoginDto) {
        let payload: TwoFactorChallengePayload;
        try {
            payload = await this.jwtService.verifyAsync<TwoFactorChallengePayload>(dto.challengeToken);
        } catch {
            throw new UnauthorizedException('Token de desafío 2FA inválido o expirado.');
        }

        if (!payload?.sub || payload.scope !== '2FA_PENDING') {
            throw new UnauthorizedException('Token de desafío 2FA inválido o expirado.');
        }

        let user;
        try {
            user = await this.usuarioRepository.findById(payload.sub);
        } catch {
            throw new UnauthorizedException('El usuario de la sesión ya no existe.');
        }

        // Verificar bloqueo temporal por cuenta (protege también contra fuerza bruta sobre TOTP)
        if (!user.password || payload.passwordVersion !== passwordVersion(user.password)) {
            throw new UnauthorizedException('La contraseña cambió. Inicia sesión nuevamente.');
        }
        this.loginLockoutService.assertNotLocked(user);

        if (!user.isVerified || user.status !== 'ACTIVE') {
            throw new UnauthorizedException('La cuenta del usuario no se encuentra activa o verificada.');
        }

        if (!user.twoFactorEnabled || !user.twoFactorSecret) {
            throw new UnauthorizedException('El segundo factor (2FA) no está configurado para esta cuenta.');
        }

        const plainSecret = this.totpService.decryptSecret(user.twoFactorSecret);
        const isCodeValid = this.totpService.verifyCode(plainSecret, dto.code);

        if (!isCodeValid) {
            const lockoutResult = await this.loginLockoutService.recordFailedAttempt(user);
            if (lockoutResult.locked) {
                throw new HttpException(
                    `Demasiados intentos fallidos. Tu cuenta ha sido bloqueada temporalmente por ${this.loginLockoutService.getLockoutDurationMinutes()} minutos.`,
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
            throw new UnauthorizedException('Código TOTP inválido o expirado.');
        }

        await this.loginLockoutService.resetLockout(user);

        const token = await this.jwtService.signAsync({
            passwordVersion: passwordVersion(user.password),
            sub: user.id,
            email: user.email,
            roleId: user.roleId,
            roleName: user.role?.name,
        });

        return {
            success: true,
            message: 'Login exitoso',
            data: {
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role?.name ?? '',
                    roleId: user.roleId,
                    ci: user.ci,
                    gender: user.gender,
                    phone: user.phone,
                    birthDate: user.birthDate
                        ? new Date(user.birthDate).toISOString().split('T')[0]
                        : null,
                    twoFactorEnabled: true,
                },
            },
        };
    }
}
