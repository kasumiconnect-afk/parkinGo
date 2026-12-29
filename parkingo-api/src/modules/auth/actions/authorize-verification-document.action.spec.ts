import { describe, it, expect, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtStrategy } from '../strategies/jwt.strategy.js';
import { passwordVersion } from '../utils/password-version.util.js';
import { AuthorizeVerificationDocumentAction } from './authorize-verification-document.action.js';
import type { VerificationDocumentRepository } from '../repositories/verification-document.repository.js';
import type { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';
import type { RoleRepository } from '../../roles/repositories/role.repository.js';
describe('Autorización de documentos privados', () => {
  function setup(roleName = 'DRIVER', owner = 'owner') {
    const jwt = { verifyAsync: vi.fn().mockResolvedValue({ sub: 'owner' }) };
    const sessions = {
      validateFresh: vi.fn().mockResolvedValue({ userId: 'owner', roleName }),
    };
    const docs = {
      findByFileUrl: vi.fn().mockResolvedValue({ userId: owner }),
    };
    return {
      action: new AuthorizeVerificationDocumentAction(
        jwt as unknown as JwtService,
        sessions as unknown as JwtStrategy,
        docs as unknown as VerificationDocumentRepository,
      ),
      jwt,
      sessions,
      docs,
    };
  }
  it('token inválido no consulta documentos', async () => {
    const f = setup();
    f.jwt.verifyAsync.mockRejectedValueOnce(Error('provider detail'));
    await expect(f.action.execute('invalid', '/file')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(f.docs.findByFileUrl).not.toHaveBeenCalled();
  });
  it('sesión revocada no consulta documentos', async () => {
    const f = setup();
    f.sessions.validateFresh.mockRejectedValueOnce(new UnauthorizedException());
    await expect(f.action.execute('token', '/file')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(f.docs.findByFileUrl).not.toHaveBeenCalled();
  });
  it('propietario obtiene acceso según registro persistido', async () => {
    const f = setup();
    await f.action.execute('token', '/file');
    expect(f.docs.findByFileUrl).toHaveBeenCalledWith('/file');
  });
  it.each(['SUPER_ADMIN', 'GENERAL_ADMIN'])(
    '%s puede revisar documentos ajenos',
    async (role) => {
      const f = setup(role, 'other');
      await expect(f.action.execute('token', '/file')).resolves.toBeUndefined();
    },
  );
  it('usuario ajeno no obtiene acceso', async () => {
    const f = setup('DRIVER', 'other');
    await expect(f.action.execute('token', '/file')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('archivo sin registro se rechaza', async () => {
    const f = setup();
    f.docs.findByFileUrl.mockResolvedValueOnce(null);
    await expect(f.action.execute('token', '/file')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('lectura sensible descarta caché previa y detecta cambio de contraseña', async () => {
    let hash = 'original-hash';
    const users = {
      findById: vi.fn(async () => ({
        password: hash,
        role: { name: 'DRIVER' },
        status: 'ACTIVE',
        isVerified: true,
      })),
    };
    const strategy = new JwtStrategy(
      new ConfigService({
        JWT_SECRET: 'test-secret-with-at-least-32-characters',
      }),
      {} as RoleRepository,
      users as unknown as UsuarioRepository,
    );
    const payload = {
      sub: 'owner',
      email: 'owner@example.com',
      roleId: 'driver',
      passwordVersion: passwordVersion(hash),
    };
    await strategy.validate(payload);
    hash = 'changed-hash';
    await expect(strategy.validateFresh(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(users.findById).toHaveBeenCalledTimes(2);
  });
});
