// src/modules/auth/actions/auth-security.spec.ts
import { BadRequestException, HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { RoleEntity } from '../../roles/entities/role.entity.js';
import { RoleRepository } from '../../roles/repositories/role.repository.js';
import { UserStatus, UsuarioEntity } from '../../usuarios/entities/usuario.entity.js';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import { EmailVerificationTokenRepository } from '../repositories/email-verification-token.repository.js';
import { LoginLockoutService } from '../services/login-lockout.service.js';
import { TotpService } from '../services/totp.service.js';
import { JwtStrategy } from '../strategies/jwt.strategy.js';
import { OtpUtil } from '../utils/otp.util.js';
import { DisableTwoFactorAuthAction } from './disable-two-factor-auth.action.js';
import { EnableTwoFactorAuthAction } from './enable-two-factor-auth.action.js';
import { LoginAuthAction } from './login-auth.action.js';
import { SetupTwoFactorAuthAction } from './setup-two-factor-auth.action.js';
import { VerifyOtpAuthAction } from './verify-otp-auth.action.js';
import { VerifyTwoFactorLoginAction } from './verify-two-factor-login.action.js';

function createInMemoryUserRepo(initialUsers: UsuarioEntity[]) {
    const store = new Map<string, UsuarioEntity>(initialUsers.map((u) => [u.id, { ...u } as UsuarioEntity]));

    const repo = {
        findByEmail: vi.fn(async (email: string) => {
            for (const user of store.values()) {
                if (user.email === email) return { ...user } as UsuarioEntity;
            }
            return null;
        }),
        findById: vi.fn(async (id: string) => {
            const user = store.get(id);
            if (!user) throw new Error('Not found');
            return { ...user } as UsuarioEntity;
        }),
        update: vi.fn(async (id: string, data: Partial<UsuarioEntity>) => {
            const existing = store.get(id);
            if (!existing) throw new Error('Not found');
            const updated = { ...existing, ...data } as UsuarioEntity;
            store.set(id, updated);
            return { ...updated } as UsuarioEntity;
        }),
    };

    return { repo: repo as unknown as UsuarioRepository, store, mocks: repo };
}

function makeRole(id: string, name: string): RoleEntity {
    const role = new RoleEntity();
    role.id = id;
    role.name = name;
    return role;
}

function makeUser(overrides: Partial<UsuarioEntity> = {}): UsuarioEntity {
    return new UsuarioEntity({
        id: 'user-1',
        email: 'admin@parkingo.com',
        password: 'hashed-password',
        isVerified: true,
        status: UserStatus.ACTIVE,
        firstName: 'Super',
        lastName: 'Admin',
        ci: '0000000',
        roleId: 'role-admin',
        role: makeRole('role-admin', 'SUPER_ADMIN'),
        failedLoginAttempts: 0,
        firstFailedLoginAt: null,
        lockedUntil: null,
        twoFactorEnabled: false,
        twoFactorSecret: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...overrides,
    });
}

describe('Seguridad de Autenticación (S06, S07, Lockout y 2FA TOTP)', () => {
    describe('S06 — VerifyOtpAuthAction', () => {
        it('rechaza OTP arbitrario para una cuenta ya verificada y NUNCA emite JWT', async () => {
            const adminUser = makeUser({ isVerified: true, status: UserStatus.ACTIVE });
            const { repo } = createInMemoryUserRepo([adminUser]);
            const tokenRepo = {
                findLatestByUserId: vi.fn(),
                incrementAttempts: vi.fn(),
                deleteByUserId: vi.fn(),
            } as unknown as EmailVerificationTokenRepository;
            const jwtService = { signAsync: vi.fn() } as unknown as JwtService;

            const action = new VerifyOtpAuthAction(repo, tokenRepo, jwtService);

            await expect(
                action.execute({ email: adminUser.email, code: '000000' }),
            ).rejects.toBeInstanceOf(BadRequestException);

            expect(jwtService.signAsync).not.toHaveBeenCalled();
            expect(tokenRepo.findLatestByUserId).not.toHaveBeenCalled();
        });

        it('marca isVerified=true pero NO emite JWT cuando la cuenta está en PENDING_APPROVAL', async () => {
            const hostUser = makeUser({
                id: 'host-1',
                email: 'host@parkingo.com',
                isVerified: false,
                status: UserStatus.PENDING_APPROVAL,
                role: makeRole('role-host', 'HOST'),
            });
            const { repo, store } = createInMemoryUserRepo([hostUser]);
            const otpCode = '654321';
            const tokenRepo = {
                findLatestByUserId: vi.fn(async () => ({
                    id: 'tok-1',
                    userId: hostUser.id,
                    codeHash: OtpUtil.hashOtp(otpCode),
                    attempts: 0,
                    expiresAt: new Date(Date.now() + 10 * 60_000),
                    createdAt: new Date(),
                })),
                incrementAttempts: vi.fn(),
                deleteByUserId: vi.fn(async () => undefined),
            } as unknown as EmailVerificationTokenRepository;
            const jwtService = { signAsync: vi.fn() } as unknown as JwtService;

            const action = new VerifyOtpAuthAction(repo, tokenRepo, jwtService);
            const result = await action.execute({ email: hostUser.email, code: otpCode });

            expect(result.success).toBe(true);
            expect('token' in result.data).toBe(false);
            expect(jwtService.signAsync).not.toHaveBeenCalled();
            expect(store.get(hostUser.id)?.isVerified).toBe(true);
        });
    });

    describe('S07 — LoginAuthAction (isVerified obligatorio)', () => {
        it('bloquea login de usuario DRIVER con isVerified=false aunque la contraseña sea correcta', async () => {
            const hashedPassword = await bcrypt.hash('DriverPass123!', 10);
            const driverUser = makeUser({
                id: 'driver-1',
                email: 'driver@parkingo.com',
                password: hashedPassword,
                isVerified: false,
                status: UserStatus.ACTIVE,
                role: makeRole('role-driver', 'DRIVER'),
            });
            const { repo } = createInMemoryUserRepo([driverUser]);
            const lockoutService = new LoginLockoutService(repo);
            const jwtService = { signAsync: vi.fn() } as unknown as JwtService;

            const action = new LoginAuthAction(repo, jwtService, lockoutService);

            await expect(
                action.execute({ email: driverUser.email, password: 'DriverPass123!' }),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            expect(jwtService.signAsync).not.toHaveBeenCalled();
        });

        it('permite login a un usuario verificado y activo', async () => {
            const hashedPassword = await bcrypt.hash('DriverPass123!', 10);
            const driverUser = makeUser({
                id: 'driver-2',
                email: 'verified@parkingo.com',
                password: hashedPassword,
                isVerified: true,
                status: UserStatus.ACTIVE,
                birthDate: new Date('2000-01-04T00:00:00.000Z'),
                role: makeRole('role-driver', 'DRIVER'),
            });
            const { repo } = createInMemoryUserRepo([driverUser]);
            const lockoutService = new LoginLockoutService(repo);
            const jwtService = { signAsync: vi.fn(async () => 'signed-jwt') } as unknown as JwtService;

            const action = new LoginAuthAction(repo, jwtService, lockoutService);
            const res = await action.execute({ email: driverUser.email, password: 'DriverPass123!' });

            expect(res.success).toBe(true);
            expect('token' in res.data && res.data.token).toBe('signed-jwt');
            expect('user' in res.data ? res.data.user?.birthDate : undefined).toBe('2000-01-04');
        });
    });

    describe('Bloqueo temporal por intentos fallidos (5 intentos / 15 min)', () => {
        it('bloquea la cuenta por 15 minutos tras 5 contraseñas incorrectas e impide el 6.º intento incluso con contraseña correcta', async () => {
            const hashedPassword = await bcrypt.hash('CorrectPass123!', 10);
            const user = makeUser({
                id: 'user-lockout',
                email: 'lockout@parkingo.com',
                password: hashedPassword,
            });
            const { repo, store } = createInMemoryUserRepo([user]);
            const lockoutService = new LoginLockoutService(repo);
            const jwtService = { signAsync: vi.fn(async () => 'signed-jwt') } as unknown as JwtService;
            const action = new LoginAuthAction(repo, jwtService, lockoutService);

            for (let attempt = 1; attempt <= 4; attempt++) {
                await expect(
                    action.execute({ email: user.email, password: 'WrongPassword!' }),
                ).rejects.toBeInstanceOf(UnauthorizedException);
            }

            // 5.º intento fallido activa el bloqueo temporal (HTTP 429)
            try {
                await action.execute({ email: user.email, password: 'WrongPassword!' });
                expect.fail('Debió lanzar HttpException 429 en el 5.º intento fallido');
            } catch (err) {
                expect(err).toBeInstanceOf(HttpException);
                expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
            }

            expect(store.get(user.id)?.lockedUntil).toBeInstanceOf(Date);

            // 6.º intento con la contraseña CORRECTA sigue bloqueado durante la ventana de 15 min
            try {
                await action.execute({ email: user.email, password: 'CorrectPass123!' });
                expect.fail('Debió bloquear la cuenta mientras lockedUntil siga vigente');
            } catch (err) {
                expect(err).toBeInstanceOf(HttpException);
                expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
            }

            expect(jwtService.signAsync).not.toHaveBeenCalled();
        });
    });

    describe('2FA (TOTP) para administradores y aislamiento en JwtStrategy', () => {
        it('ejecuta flujo completo setup -> enable -> login (challengeToken) -> rechazo en JwtStrategy -> verify 2FA -> disable', async () => {
            const hashedPassword = await bcrypt.hash('AdminSecret123!', 10);
            const admin = makeUser({
                id: 'admin-2fa',
                email: 'superadmin@parkingo.com',
                password: hashedPassword,
                role: makeRole('role-super', 'SUPER_ADMIN'),
            });
            const { repo } = createInMemoryUserRepo([admin]);
            const configService = {
                get: (key: string) =>
                    key === 'JWT_SECRET' ? 'test-jwt-secret-key-123456' : undefined,
            } as unknown as ConfigService;

            const jwtService = new JwtService({ secret: 'test-jwt-secret-key-123456' });
            const totpService = new TotpService(configService);
            const lockoutService = new LoginLockoutService(repo, configService);

            // 1. Setup 2FA
            const setupAction = new SetupTwoFactorAuthAction(repo, totpService);
            const setupRes = await setupAction.execute(admin.id);
            expect(setupRes.data.secret).toBeTruthy();
            expect(setupRes.data.otpAuthUrl).toContain('otpauth://totp/');
            expect(setupRes.data.qrCodeDataUrl).toContain('data:image/png;base64,');

            // 2. Enable 2FA con código TOTP válido
            const enableAction = new EnableTwoFactorAuthAction(repo, totpService);
            const validCode = totpService.generateCode(setupRes.data.secret);
            const enableRes = await enableAction.execute(admin.id, { code: validCode });
            expect(enableRes.data.twoFactorEnabled).toBe(true);

            // 3. Login ahora devuelve challengeToken (NO JWT definitivo)
            const loginAction = new LoginAuthAction(repo, jwtService, lockoutService);
            const loginRes = await loginAction.execute({
                email: admin.email,
                password: 'AdminSecret123!',
            });
            expect('requiresTwoFactor' in loginRes && loginRes.requiresTwoFactor).toBe(true);
            const challengeToken: string =
                'challengeToken' in loginRes.data && typeof loginRes.data.challengeToken === 'string'
                    ? loginRes.data.challengeToken
                    : '';
            expect(challengeToken).toBeTruthy();

            // 4. JwtStrategy rechaza challengeToken (scope: 2FA_PENDING) en rutas protegidas
            const roleRepo = { findById: vi.fn() } as unknown as RoleRepository;
            const jwtStrategy = new JwtStrategy(configService, roleRepo, repo);
            const decodedChallenge = await jwtService.verifyAsync(challengeToken);
            await expect(jwtStrategy.validate(decodedChallenge)).rejects.toBeInstanceOf(
                UnauthorizedException,
            );

            // 5. Verificar login 2FA con código TOTP válido emite JWT definitivo
            const verify2faAction = new VerifyTwoFactorLoginAction(
                repo,
                jwtService,
                totpService,
                lockoutService,
            );
            const finalRes = await verify2faAction.execute({
                challengeToken,
                code: totpService.generateCode(setupRes.data.secret),
            });
            expect(finalRes.success).toBe(true);
            expect(finalRes.data.token).toBeTruthy();

            // El JWT definitivo SÍ pasa JwtStrategy.validate
            const decodedFinal = await jwtService.verifyAsync(finalRes.data.token);
            const validatedUser = await jwtStrategy.validate(decodedFinal);
            expect(validatedUser.userId).toBe(admin.id);
            expect(validatedUser.roleName).toBe('SUPER_ADMIN');

            // 6. Deshabilitar 2FA exige contraseña y TOTP válidos
            const disableAction = new DisableTwoFactorAuthAction(repo, totpService);
            const disableRes = await disableAction.execute(admin.id, {
                password: 'AdminSecret123!',
                code: totpService.generateCode(setupRes.data.secret),
            });
            expect(disableRes.data.twoFactorEnabled).toBe(false);
        });
    });
});
