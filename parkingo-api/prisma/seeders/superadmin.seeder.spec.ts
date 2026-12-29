import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcrypt';
import {
  bootstrapCredentials,
  bootstrapSuperAdmin,
} from './superadmin.seeder.js';
const credentials = {
  email: 'bootstrap@example.com',
  password: 'Test-only-long-secret!42',
  ci: 'TEST-CI',
};
function setup(existing = false, initialized = false) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          existing
            ? { id: 'existing', status: 'SUSPENDED', roleId: 'driver' }
            : null,
        ),
      findFirst: vi.fn().mockResolvedValue(initialized ? { id: 'root' } : null),
      create: vi.fn().mockResolvedValue({ id: 'new' }),
    },
    role: { findUnique: vi.fn().mockResolvedValue({ id: 'super-role' }) },
  };
  const prisma = {
    $transaction: vi
      .fn()
      .mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
  };
  return {
    tx,
    prisma: prisma as unknown as Parameters<typeof bootstrapSuperAdmin>[0],
  };
}
describe('Inicialización segura de superadministrador', () => {
  it('rechaza configuración ausente y no usa credenciales predeterminadas', () => {
    expect(() => bootstrapCredentials({})).toThrow();
  });
  it.each(['', 'password123', 'a'.repeat(73), 'á'.repeat(37)])(
    'rechaza contraseña ausente, corta o truncable por bcrypt',
    (password) => {
      expect(() =>
        bootstrapCredentials({
          BOOTSTRAP_SUPERADMIN_EMAIL: credentials.email,
          BOOTSTRAP_SUPERADMIN_CI: credentials.ci,
          BOOTSTRAP_SUPERADMIN_PASSWORD: password,
        }),
      ).toThrow();
    },
  );
  it('normaliza correo sin modificar la contraseña', () => {
    expect(
      bootstrapCredentials({
        BOOTSTRAP_SUPERADMIN_EMAIL: ' Bootstrap@Example.com ',
        BOOTSTRAP_SUPERADMIN_CI: ' TEST-CI ',
        BOOTSTRAP_SUPERADMIN_PASSWORD: credentials.password,
      }),
    ).toEqual(credentials);
  });
  it('no promueve, reactiva ni sobrescribe cuentas existentes', async () => {
    const { tx, prisma } = setup(true);
    expect(await bootstrapSuperAdmin(prisma, credentials)).toBe('unchanged');
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.role.findUnique).not.toHaveBeenCalled();
  });
  it('no crea administradores adicionales cambiando el correo configurado', async () => {
    const { tx, prisma } = setup(false, true);
    expect(await bootstrapSuperAdmin(prisma, credentials)).toBe('unchanged');
    expect(tx.user.create).not.toHaveBeenCalled();
  });
  it('crea únicamente una cuenta nueva con hash y rol esperado', async () => {
    const { tx, prisma } = setup();
    expect(await bootstrapSuperAdmin(prisma, credentials)).toBe('created');
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      email: credentials.email,
      ci: credentials.ci,
      roleId: 'super-role',
      isVerified: true,
      status: 'ACTIVE',
    });
    expect(data.password).not.toBe(credentials.password);
    expect(await bcrypt.compare(credentials.password, data.password)).toBe(
      true,
    );
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
  });
  it('sin rol SUPER_ADMIN falla sin crear usuarios', async () => {
    const { tx, prisma } = setup();
    tx.role.findUnique.mockResolvedValueOnce(null);
    await expect(bootstrapSuperAdmin(prisma, credentials)).rejects.toThrow(
      'roles',
    );
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
