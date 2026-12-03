// src/modules/auth/services/login-lockout.service.ts
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsuarioEntity } from '../../usuarios/entities/usuario.entity.js';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';

export interface LockoutAttemptResult {
    locked: boolean;
    attempts: number;
    lockedUntil: Date | null;
}

@Injectable()
export class LoginLockoutService {
    private readonly maxAttempts: number;
    private readonly windowMinutes: number;
    private readonly durationMinutes: number;

    constructor(
        private readonly usuarioRepository: UsuarioRepository,
        configService?: ConfigService,
    ) {
        this.maxAttempts = this.parsePositiveInt(
            configService?.get<string>('AUTH_LOCKOUT_MAX_ATTEMPTS'),
            5,
        );
        this.windowMinutes = this.parsePositiveInt(
            configService?.get<string>('AUTH_LOCKOUT_WINDOW_MINUTES'),
            15,
        );
        this.durationMinutes = this.parsePositiveInt(
            configService?.get<string>('AUTH_LOCKOUT_DURATION_MINUTES'),
            15,
        );
    }

    private parsePositiveInt(raw: string | undefined, fallback: number): number {
        const parsed = Number.parseInt(raw ?? '', 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    }

    /**
     * Verifica si la cuenta tiene un bloqueo temporal activo (independiente de la IP).
     */
    assertNotLocked(user: UsuarioEntity, now: Date = new Date()): void {
        if (!user.lockedUntil) {
            return;
        }

        const lockedUntilDate = new Date(user.lockedUntil);
        if (lockedUntilDate.getTime() > now.getTime()) {
            const remainingMs = lockedUntilDate.getTime() - now.getTime();
            const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
            throw new HttpException(
                `Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta nuevamente en ${remainingMinutes} minuto(s).`,
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }
    }

    /**
     * Registra un intento fallido dentro de la ventana deslizante y bloquea la cuenta al alcanzar el umbral.
     */
    async recordFailedAttempt(
        user: UsuarioEntity,
        now: Date = new Date(),
    ): Promise<LockoutAttemptResult> {
        const windowMs = this.windowMinutes * 60_000;
        const durationMs = this.durationMinutes * 60_000;

        const firstFailed = user.firstFailedLoginAt ? new Date(user.firstFailedLoginAt) : null;
        const isWithinWindow =
            firstFailed !== null && now.getTime() - firstFailed.getTime() <= windowMs;

        const nextAttempts = isWithinWindow ? (user.failedLoginAttempts ?? 0) + 1 : 1;
        const nextFirstFailedAt = isWithinWindow && firstFailed ? firstFailed : now;

        if (nextAttempts >= this.maxAttempts) {
            const lockedUntil = new Date(now.getTime() + durationMs);
            await this.usuarioRepository.update(user.id, {
                failedLoginAttempts: nextAttempts,
                firstFailedLoginAt: nextFirstFailedAt,
                lockedUntil,
            });
            return { locked: true, attempts: nextAttempts, lockedUntil };
        }

        await this.usuarioRepository.update(user.id, {
            failedLoginAttempts: nextAttempts,
            firstFailedLoginAt: nextFirstFailedAt,
            lockedUntil: null,
        });

        return { locked: false, attempts: nextAttempts, lockedUntil: null };
    }

    /**
     * Reinicia el contador de intentos fallidos y limpia bloqueos expirados tras un acceso exitoso.
     */
    async resetLockout(user: UsuarioEntity): Promise<void> {
        const hasLockoutState =
            (user.failedLoginAttempts ?? 0) > 0 ||
            user.firstFailedLoginAt !== null && user.firstFailedLoginAt !== undefined ||
            user.lockedUntil !== null && user.lockedUntil !== undefined;

        if (!hasLockoutState) {
            return;
        }

        await this.usuarioRepository.update(user.id, {
            failedLoginAttempts: 0,
            firstFailedLoginAt: null,
            lockedUntil: null,
        });
    }

    getLockoutDurationMinutes(): number {
        return this.durationMinutes;
    }
}
