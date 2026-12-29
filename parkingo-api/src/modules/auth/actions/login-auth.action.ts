// src/modules/auth/actions/login-auth.action.ts
import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginAuthDto } from '../dto/login-auth.dto.js';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { LoginLockoutService } from '../services/login-lockout.service.js';
import { passwordVersion } from '../utils/password-version.util.js';

@Injectable()
export class LoginAuthAction {
    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        private readonly jwtService: JwtService,
        private readonly loginLockoutService: LoginLockoutService,
    ) { }

    async execute(dto: LoginAuthDto) {
        const { email, password } = dto;

        // 1. Buscar al usuario por correo
        const user = await this.usuarioRepository.findByEmail(email);
        if (!user || !user.password) {
            throw new UnauthorizedException('Credenciales inválidas');
        }

        // 2. Validar si la cuenta se encuentra bloqueada temporalmente (independiente de la IP)
        this.loginLockoutService.assertNotLocked(user);

        // 3. Verificar la contraseña y registrar intentos fallidos en caso de error
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            const lockoutResult = await this.loginLockoutService.recordFailedAttempt(user);
            if (lockoutResult.locked) {
                throw new HttpException(
                    `Demasiados intentos fallidos. Tu cuenta ha sido bloqueada temporalmente por ${this.loginLockoutService.getLockoutDurationMinutes()} minutos.`,
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
            throw new UnauthorizedException('Credenciales inválidas');
        }

        // 4. Exigir verificación de correo electrónico obligatoria (Remediación S07)
        if (!user.isVerified) {
            throw new UnauthorizedException('Debes verificar tu correo electrónico antes de iniciar sesión.');
        }

        // 5. Validar que la cuenta esté activa (bloquea PENDING_APPROVAL, INACTIVE, SUSPENDED, DELETED)
        if (user.status === 'PENDING_APPROVAL') {
            throw new UnauthorizedException(
                'Tu cuenta está siendo verificada por un administrador. Una vez aprobada tu documentación, se te permitirá el acceso.',
            );
        }
        if (user.status !== 'ACTIVE') {
            throw new UnauthorizedException('La cuenta del usuario no se encuentra activa.');
        }

        // 6. Reiniciar contador de intentos fallidos tras validación exitosa de credenciales
        await this.loginLockoutService.resetLockout(user);

        // 7. Si el usuario tiene 2FA activo, emitir token temporal de desafío en lugar del JWT de sesión
        if (user.twoFactorEnabled && user.twoFactorSecret) {
            const challengeToken = await this.jwtService.signAsync(
                {
                    sub: user.id,
                    email: user.email,
                    roleId: user.roleId,
                    roleName: user.role?.name,
                    scope: '2FA_PENDING',
                    passwordVersion: passwordVersion(user.password),
                },
                { expiresIn: '5m' },
            );

            return {
                success: true,
                requiresTwoFactor: true,
                message: 'Ingresa el código de 6 dígitos de tu aplicación autenticadora.',
                data: {
                    challengeToken,
                },
            };
        }

        // 8. Crear el "Payload" que irá dentro del JWT
        const payload = {
            passwordVersion: passwordVersion(user.password),
            sub: user.id,
            email: user.email,
            roleId: user.roleId,
            roleName: user.role?.name,
        };

        // 9. Firmar y generar el Token de sesión
        const token = await this.jwtService.signAsync(payload);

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
                    twoFactorEnabled: user.twoFactorEnabled ?? false,
                }
            }
        };
    }
}
