import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, ConflictException } from '@nestjs/common';
import { PrismaUsuarioRepository } from './prisma-usuario.repository.js';
import type { PrismaService } from '../../../database/prisma/prisma.service.js';
import { UserStatus, type UsuarioEntity } from '../entities/usuario.entity.js';
vi.mock('../mappers/usuario.mapper.js', () => ({
  UsuarioMapper: { toDomain: (value: unknown) => value },
}));
function setup(count = 1, requesterRole = 'SUPER_ADMIN') {
  const target = {
    id: 'root',
    roleId: 'super-role',
    role: { name: 'SUPER_ADMIN' },
    status: 'ACTIVE',
    isVerified: true,
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'root' }]),
    reservacion: { findFirst: vi.fn().mockResolvedValue(null) },
    movimiento: { findFirst: vi.fn().mockResolvedValue(null) },
    user: {
      findUnique: vi
        .fn()
        .mockImplementation(async ({ where }: { where: { id: string } }) =>
          where.id === 'actor'
            ? { ...target, id: 'actor', role: { name: requesterRole } }
            : target,
        ),
      count: vi.fn().mockResolvedValue(count),
      update: vi.fn().mockResolvedValue(target),
      delete: vi.fn().mockResolvedValue(target),
    },
  };
  const prisma = {
    $transaction: vi
      .fn()
      .mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
  };
  return {
    repo: new PrismaUsuarioRepository(prisma as unknown as PrismaService),
    tx,
  };
}
const actor = { userId: 'actor', roleName: 'SUPER_ADMIN' };
describe('Jerarquía administrativa y último superadministrador', () => {
  it('revalida el rol del solicitante dentro de la transacción', async () => {
    const { repo, tx } = setup(2, 'GENERAL_ADMIN');
    await expect(
      repo.update('root', { password: 'hash' }, actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.user.update).not.toHaveBeenCalled();
  });
  it('impide eliminación por GENERAL_ADMIN incluso con contexto antiguo', async () => {
    const { repo, tx } = setup(2, 'GENERAL_ADMIN');
    await expect(repo.delete('root', actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(tx.user.delete).not.toHaveBeenCalled();
  });
  it.each([
    UserStatus.INACTIVE,
    UserStatus.SUSPENDED,
    UserStatus.DELETED,
    UserStatus.PENDING_APPROVAL,
  ])('protege al último administrador de estado %s', async (status) => {
    const { repo, tx } = setup();
    await expect(repo.update('root', { status }, actor)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.user.update).not.toHaveBeenCalled();
  });
  it.each([
    { roleId: 'driver-role' },
    { isVerified: false },
  ] satisfies Partial<UsuarioEntity>[])(
    'protege degradación y pérdida de verificación: %j',
    async (data) => {
      const { repo, tx } = setup();
      await expect(repo.update('root', data, actor)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(tx.user.update).not.toHaveBeenCalled();
    },
  );
  it('rechaza eliminar al último administrador', async () => {
    const { repo, tx } = setup();
    await expect(repo.delete('root', actor)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.user.delete).not.toHaveBeenCalled();
  });
  it('permite eliminar cuando existe otro administrador activo y verificado', async () => {
    const { repo, tx } = setup(2);
    await repo.delete('root', actor);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.user.count).toHaveBeenCalledWith({
      where: {
        role: { name: 'SUPER_ADMIN' },
        status: 'ACTIVE',
        isVerified: true,
      },
    });
    expect(tx.user.delete).toHaveBeenCalledOnce();
  });
  it('conserva edición de perfil y contraseña del último administrador', async () => {
    const { repo, tx } = setup();
    await repo.update('root', { firstName: 'Propio', password: 'hash' }, actor);
    expect(tx.user.update).toHaveBeenCalledOnce();
    expect(tx.user.count).not.toHaveBeenCalled();
  });
});
