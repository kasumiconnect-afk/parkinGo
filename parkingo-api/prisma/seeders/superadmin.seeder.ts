import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcrypt';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export interface BootstrapCredentials {
  email: string;
  password: string;
  ci: string;
}

export function bootstrapCredentials(
  env: NodeJS.ProcessEnv,
): BootstrapCredentials {
  const email = env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const password = env.BOOTSTRAP_SUPERADMIN_PASSWORD ?? '';
  const ci = env.BOOTSTRAP_SUPERADMIN_CI?.trim() ?? '';
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !ci ||
    password.trim().length < 16 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Configura BOOTSTRAP_SUPERADMIN_EMAIL, BOOTSTRAP_SUPERADMIN_CI y una contraseña de 16 caracteres como mínimo y 72 bytes como máximo.',
    );
  }
  return { email, password, ci };
}

export async function bootstrapSuperAdmin(
  prisma: Pick<PrismaClient, '$transaction'>,
  credentials: BootstrapCredentials,
): Promise<'created' | 'unchanged'> {
  return prisma.$transaction(
    async (tx) => {
      // Mismo bloqueo de las mutaciones administrativas: evita creaciones simultáneas.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(74110321)::text`;
      const existing = await tx.user.findUnique({
        where: { email: credentials.email },
      });
      if (existing) return 'unchanged'; // Nunca promover, reactivar ni restablecer cuentas existentes.
      const initialized = await tx.user.findFirst({
        where: { role: { name: 'SUPER_ADMIN' } },
        select: { id: true },
      });
      if (initialized) return 'unchanged'; // Solo inicialización; cuentas adicionales se gestionan desde la aplicación.
      const role = await tx.role.findUnique({ where: { name: 'SUPER_ADMIN' } });
      if (!role) throw new Error('Ejecuta primero el seeder de roles.');
      const password = await bcrypt.hash(credentials.password, 12);
      await tx.user.create({
        data: {
          email: credentials.email,
          password,
          ci: credentials.ci,
          firstName: 'Super',
          lastName: 'Admin',
          roleId: role.id,
          status: 'ACTIVE',
          isVerified: true,
        },
      });
      return 'created';
    },
    { isolationLevel: 'ReadCommitted' },
  );
}

async function runSeeder(): Promise<void> {
  let prisma: PrismaClient | undefined;
  try {
    await import('dotenv/config');
    const credentials = bootstrapCredentials(process.env);
    if (!process.env.DATABASE_URL)
      throw new Error('DATABASE_URL es obligatoria.');
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    const result = await bootstrapSuperAdmin(prisma, credentials);
    console.log(
      result === 'created'
        ? 'Superadministrador inicial creado.'
        : 'Inicialización omitida: ya existe la cuenta indicada o un superadministrador. No se modificó ninguna cuenta.',
    );
  } catch {
    // No imprimir errores Prisma ni parámetros: podrían contener credenciales o conexión.
    console.error(
      'No se pudo inicializar el superadministrador. Verifica las variables BOOTSTRAP_SUPERADMIN_*, DATABASE_URL, el rol SUPER_ADMIN y que el CI esté disponible. La contraseña debe tener entre 16 caracteres y 72 bytes.',
    );
    process.exitCode = 1;
  } finally {
    if (prisma) {
      try {
        await prisma.$disconnect();
      } catch {
        console.error('No se pudo cerrar la conexión de inicialización.');
        process.exitCode = 1;
      }
    }
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  await runSeeder();
}
