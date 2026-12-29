// src/modules/auth/actions/verify-otp-auth.action.ts
import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { VerifyOtpDto } from '../dto/verify-otp.dto.js';
import { EmailVerificationTokenRepository } from '../repositories/email-verification-token.repository.js';
import { OtpUtil } from '../utils/otp.util.js';
import { passwordVersion } from '../utils/password-version.util.js';

@Injectable()
export class VerifyOtpAuthAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly tokenRepository: EmailVerificationTokenRepository,
        private readonly jwtService: JwtService,
    ) {}

    async execute(dto: VerifyOtpDto) {
        const { email, code } = dto;

        // 1. Localizar al usuario (mensaje genérico para prevenir enumeración de cuentas)
        const user = await this.usuarioRepository.findByEmail(email);
        if (!user) {
            throw new BadRequestException('Código de verificación inválido o expirado.');
        }

        // 2. Nunca emitir sesión desde verify-otp si la cuenta ya fue verificada previamente (Remediación S06)
        if (user.isVerified) {
            throw new BadRequestException(
                'Esta cuenta ya fue verificada previamente. Inicia sesión con tus credenciales.',
            );
        }

        // 3. Localizar el token activo más reciente
        const tokenRecord = await this.tokenRepository.findLatestByUserId(user.id);
        if (!tokenRecord) {
            throw new BadRequestException('No hay ningún código de verificación activo. Por favor solicita uno nuevo.');
        }

        // 4. Validar expiración
        if (new Date() > new Date(tokenRecord.expiresAt)) {
            throw new BadRequestException('El código de verificación ha expirado. Por favor solicita uno nuevo.');
        }

        // 5. Validar límite de intentos fallidos
        if (tokenRecord.attempts >= 5) {
            throw new BadRequestException(
                'Has superado el número máximo de intentos permitidos (5). Solicita un nuevo código de verificación.',
            );
        }

        // 6. Comparar código ingresado
        const isValid = OtpUtil.verifyOtp(code, tokenRecord.codeHash);
        if (!isValid) {
            await this.tokenRepository.incrementAttempts(tokenRecord.id);
            const remaining = 5 - (tokenRecord.attempts + 1);
            throw new BadRequestException(
                `Código incorrecto. Te ${remaining === 1 ? 'queda 1 intento' : `quedan ${remaining} intentos`}.`,
            );
        }

        // 7. Marcar usuario como verificado y limpiar tokens
        await this.usuarioRepository.update(user.id, { isVerified: true });
        await this.tokenRepository.deleteByUserId(user.id);

        // 8. Si la cuenta requiere aprobación administrativa o no está ACTIVE, confirmar verificación sin emitir JWT
        const formattedBirthDate = user.birthDate
            ? new Date(user.birthDate).toISOString().split('T')[0]
            : null;

        if (user.status !== 'ACTIVE') {
            return {
                success: true,
                requiresDocumentReview: user.status === 'PENDING_APPROVAL',
                message:
                    user.status === 'PENDING_APPROVAL'
                        ? '¡Correo electrónico verificado exitosamente! Tu cuenta permanece pendiente de aprobación administrativa.'
                        : '¡Correo electrónico verificado exitosamente! Tu cuenta aún no se encuentra activa.',
                data: {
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
                        birthDate: formattedBirthDate,
                        status: user.status,
                        isVerified: true,
                    },
                },
            };
        }

        // 9. Generar token de sesión JWT solo para cuentas activas recién verificadas
        const token = await this.jwtService.signAsync({
            passwordVersion: passwordVersion(user.password!),
            sub: user.id,
            email: user.email,
            roleId: user.roleId,
            roleName: user.role?.name,
        });

        return {
            success: true,
            message: '¡Correo electrónico verificado exitosamente!',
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
                    birthDate: formattedBirthDate,
                    status: user.status,
                    isVerified: true,
                },
            },
        };
    }
}
