import { afterEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { MailerService } from '../../mailer/mailer.service.js';
import { RoleRepository } from '../../roles/repositories/role.repository.js';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import {
  PasswordRecoveryRepository,
  type PasswordRecoveryAccount,
} from '../repositories/password-recovery.repository.js';
import { PrismaPasswordRecoveryRepository } from '../repositories/prisma-password-recovery.repository.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { PasswordResetTokenService } from '../services/password-reset-token.service.js';
import { JwtStrategy } from '../strategies/jwt.strategy.js';
import { passwordVersion } from '../utils/password-version.util.js';
import { RequestPasswordResetAction } from './request-password-reset.action.js';
import { ResetPasswordAction } from './reset-password.action.js';

const secret = 'test-only-password-recovery-secret-with-entropy';
const config = new ConfigService({
  JWT_SECRET: secret,
  PASSWORD_RESET_FRONTEND_URL: 'http://localhost:5173',
});
const jwt = new JwtService({ secret });
afterEach(() => vi.useRealTimers());

async function fixture() {
  let account: PasswordRecoveryAccount | null = {
    id: 'user-reset',
    email: 'driver@example.com',
    firstName: 'Conductor',
    password: await bcrypt.hash('OldPassword123!', 4),
    status: 'ACTIVE',
    isVerified: true,
  };
  const accounts = {
    findByEmail: vi.fn(async () => account && { ...account }),
    findById: vi.fn(async () => account && { ...account }),
    replacePassword: vi.fn(
      async (before: PasswordRecoveryAccount, password: string) => {
        if (
          !account ||
          before.password !== account.password ||
          account.status !== 'ACTIVE' ||
          !account.isVerified
        )
          return false;
        account = { ...account, password };
        return true;
      },
    ),
  };
  const tokens = new PasswordResetTokenService(config, jwt);
  const sessions = { invalidateUser: vi.fn() };
  const action = new ResetPasswordAction(
    accounts,
    tokens,
    sessions as unknown as JwtStrategy,
  );
  const mailer = { sendPasswordResetEmail: vi.fn(async () => true) };
  const request = new RequestPasswordResetAction(
    accounts,
    tokens,
    mailer as unknown as MailerService,
  );
  const link = await tokens.create(account);
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get('token')!;
  return {
    accounts,
    tokens,
    sessions,
    action,
    request,
    mailer,
    token,
    link,
    get account() {
      return account;
    },
    setAccount(value: PasswordRecoveryAccount | null) {
      account = value;
    },
  };
}

describe('Recuperación de contraseña sin cambios de esquema', () => {
  it('genera enlace al origen confiable con fragmento, 15 minutos y propósito exclusivo', async () => {
    const f = await fixture();
    const url = new URL(f.link);
    expect(url.origin).toBe('http://localhost:5173');
    expect(url.search).toBe('?mode=reset-password');
    expect(url.searchParams.has('token')).toBe(false);
    const payload = jwt.decode<{ purpose: string; exp: number; iat: number }>(
      f.token,
    );
    expect(payload.purpose).toBe('PASSWORD_RESET');
    expect(payload.exp - payload.iat).toBe(900);
    await expect(jwt.verifyAsync(f.token)).rejects.toThrow();
  });
  it('envía correo a una cuenta activa y devuelve respuesta sin enlace ni datos de cuenta', async () => {
    const f = await fixture();
    const result = await f.request.execute({ email: ' DRIVER@EXAMPLE.COM ' });
    expect(f.accounts.findByEmail).toHaveBeenCalledWith('driver@example.com');
    expect(f.mailer.sendPasswordResetEmail).toHaveBeenCalledWith(
      'driver@example.com',
      'Conductor',
      expect.stringContaining('#token='),
    );
    expect(result).toEqual({
      success: true,
      message: expect.stringContaining('Si el correo'),
    });
    expect(JSON.stringify(result)).not.toContain('token');
  });
  for (const state of [
    'missing',
    'unverified',
    'SUSPENDED',
    'PENDING_APPROVAL',
  ]) {
    it(`no envía ni revela cuentas ${state}`, async () => {
      const f = await fixture();
      const expected = await f.request.execute({ email: 'first@example.com' });
      f.mailer.sendPasswordResetEmail.mockClear();
      f.setAccount(
        state === 'missing'
          ? null
          : {
              ...f.account!,
              ...(state === 'unverified'
                ? { isVerified: false }
                : { status: state }),
            },
      );
      expect(await f.request.execute({ email: 'second@example.com' })).toEqual(
        expected,
      );
      expect(f.mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
    });
  }
  it('limita reenvíos por correo aunque cambie mayúsculas', async () => {
    const f = await fixture();
    await f.request.execute({ email: 'driver@example.com' });
    await f.request.execute({ email: 'DRIVER@example.com' });
    expect(f.mailer.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });
  it('fallo de correo conserva mensaje genérico', async () => {
    const f = await fixture();
    f.mailer.sendPasswordResetEmail.mockRejectedValueOnce(
      new Error('SMTP offline'),
    );
    expect(
      (await f.request.execute({ email: 'driver@example.com' })).success,
    ).toBe(true);
  });
  it('cambia hash, consume todos los enlaces anteriores, invalida sesión y no inicia sesión', async () => {
    const f = await fixture();
    const extra = new URLSearchParams(
      new URL(await f.tokens.create(f.account!)).hash.slice(1),
    ).get('token')!;
    const result = await f.action.execute({
      token: f.token,
      password: 'NewPassword123!',
    });
    expect(await bcrypt.compare('NewPassword123!', f.account!.password)).toBe(
      true,
    );
    expect(f.sessions.invalidateUser).toHaveBeenCalledWith('user-reset');
    expect(result).not.toHaveProperty('token');
    await expect(
      f.action.execute({ token: f.token, password: 'AnotherPassword1!' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      f.action.execute({ token: extra, password: 'AnotherPassword1!' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('dos cambios simultáneos solo permiten un ganador', async () => {
    const f = await fixture();
    const results = await Promise.allSettled([
      f.action.execute({ token: f.token, password: 'NewPassword123!' }),
      f.action.execute({ token: f.token, password: 'OtherPassword123!' }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
  });
  it('enlace vencido no modifica contraseña', async () => {
    const f = await fixture();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 901000);
    await expect(
      f.action.execute({ token: f.token, password: 'NewPassword123!' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(f.accounts.replacePassword).not.toHaveBeenCalled();
  });
  it('token alterado o token de sesión no autoriza cambio', async () => {
    const f = await fixture();
    for (const token of [
      'invalid',
      f.token.slice(0, -8) + 'tampered',
      await jwt.signAsync({ sub: f.account!.id }),
    ]) {
      await expect(
        f.action.execute({ token, password: 'NewPassword123!' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(f.accounts.replacePassword).not.toHaveBeenCalled();
  });
  for (const field of ['password', 'email', 'status', 'isVerified'] as const) {
    it(`cambio de ${field} invalida el enlace`, async () => {
      const f = await fixture();
      f.setAccount({
        ...f.account!,
        ...(field === 'isVerified'
          ? { isVerified: false }
          : field === 'status'
            ? { status: 'SUSPENDED' }
            : { [field]: 'changed' }),
      });
      await expect(
        f.action.execute({ token: f.token, password: 'NewPassword123!' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(f.accounts.replacePassword).not.toHaveBeenCalled();
    });
  }
  it('rechaza contraseña idéntica y truncamiento bcrypt por bytes', async () => {
    const f = await fixture();
    for (const password of ['OldPassword123!', 'short', 'é'.repeat(40)]) {
      await expect(
        f.action.execute({ token: f.token, password }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(f.accounts.replacePassword).not.toHaveBeenCalled();
  });
  it('rechaza origen HTTP externo en la configuración', async () => {
    const f = await fixture();
    const bad = new PasswordResetTokenService(
      new ConfigService({
        JWT_SECRET: secret,
        PASSWORD_RESET_FRONTEND_URL: 'http://example.com',
      }),
      jwt,
    );
    await expect(bad.create(f.account!)).rejects.toThrow();
  });
  it('sesión antigua deja de validar tras vaciar caché y cambiar hash', async () => {
    const f = await fixture();
    const users = {
      findById: vi.fn(async () => ({ ...f.account, role: { name: 'DRIVER' } })),
    };
    const strategy = new JwtStrategy(
      config,
      {} as RoleRepository,
      users as unknown as UsuarioRepository,
    );
    const payload = {
      sub: f.account!.id,
      email: f.account!.email,
      roleId: 'driver-role',
      passwordVersion: passwordVersion(f.account!.password),
    };
    await expect(strategy.validate(payload)).resolves.toHaveProperty(
      'userId',
      f.account!.id,
    );
    f.setAccount({ ...f.account!, password: 'new-bcrypt-hash' });
    strategy.invalidateUser(f.account!.id);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      strategy.validate({ ...payload, passwordVersion: undefined }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('persistencia compara hash y permisos de cuenta atómicamente, sin alterar 2FA', async () => {
    const f = await fixture();
    const prisma = { user: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const repo: PasswordRecoveryRepository =
      new PrismaPasswordRecoveryRepository(prisma as unknown as PrismaService);
    expect(await repo.replacePassword(f.account!, 'new-hash')).toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: f.account!.id,
        email: f.account!.email,
        password: f.account!.password,
        status: 'ACTIVE',
        isVerified: true,
      },
      data: {
        password: 'new-hash',
        failedLoginAttempts: 0,
        firstFailedLoginAt: null,
        lockedUntil: null,
      },
    });
  });
});
