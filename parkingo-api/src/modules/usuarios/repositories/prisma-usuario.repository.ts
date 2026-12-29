import {
  assertNoReservationHistory,
  rethrowHistoryDeleteError,
} from '../../../database/prisma/reservation-history.js';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { UsuarioEntity } from '../entities/usuario.entity.js';
import { UsuarioMapper } from '../mappers/usuario.mapper.js';
import { Prisma } from '@prisma/client';
import {
  UsuarioRepository,
  type UsuarioMutationActor,
} from './usuario.repository.js';

@Injectable()
export class PrismaUsuarioRepository implements UsuarioRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filter?: {
    createdById?: string;
    roleName?: string;
  }): Promise<UsuarioEntity[]> {
    const where: Prisma.UserWhereInput = {};
    if (filter?.createdById) {
      where.createdById = filter.createdById;
    }
    if (filter?.roleName) {
      if (
        filter.roleName === 'PARKING_OPERATOR' ||
        filter.roleName === 'OPERATOR'
      ) {
        where.role = { name: { in: ['PARKING_OPERATOR', 'OPERATOR'] } };
      } else {
        where.role = { name: filter.roleName };
      }
    }

    const users = await this.prisma.user.findMany({
      where,
      include: { role: true, verificationDocuments: true },
      orderBy: { createdAt: 'desc' },
    });
    return users.map((user) => UsuarioMapper.toDomain(user));
  }

  async findById(id: string): Promise<UsuarioEntity> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true, verificationDocuments: true },
    });
    if (!user)
      throw new NotFoundException(`Usuario con ID ${id} no encontrado.`);
    return UsuarioMapper.toDomain(user);
  }

  async findByEmail(email: string): Promise<UsuarioEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
    return user ? UsuarioMapper.toDomain(user) : null;
  }

  async findByCi(ci: string): Promise<UsuarioEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { ci },
      include: { role: true },
    });
    return user ? UsuarioMapper.toDomain(user) : null;
  }

  async create(data: Partial<UsuarioEntity>): Promise<UsuarioEntity> {
    const user = await this.prisma.user.create({
      data: {
        email: data.email!,
        password: data.password!,
        firstName: data.firstName!,
        lastName: data.lastName!,
        ci: data.ci!,
        roleId: data.roleId!,
        gender: data.gender,
        phone: data.phone,
        photoUrl: data.photoUrl,
        status: data.status,
        isVerified: data.isVerified,
        birthDate: data.birthDate ? new Date(data.birthDate) : undefined,
        createdById: data.createdById,
        termsAccepted: data.termsAccepted ?? false,
        termsAcceptedAt: data.termsAcceptedAt,
      },
      include: { role: true, verificationDocuments: true },
    });
    return UsuarioMapper.toDomain(user);
  }

  async update(
    id: string,
    data: Partial<UsuarioEntity>,
    actor?: UsuarioMutationActor,
  ): Promise<UsuarioEntity> {
    try {
      const {
        email,
        password,
        isVerified,
        status,
        photoUrl,
        firstName,
        lastName,
        gender,
        ci,
        phone,
        roleId,
        termsAccepted,
        termsAcceptedAt,
        failedLoginAttempts,
        firstFailedLoginAt,
        lockedUntil,
        twoFactorEnabled,
        twoFactorSecret,
      } = data;

      const user = await this.prisma.$transaction(
        async (tx) => {
          await this.protectSuperAdmin(tx, id, data, false, actor);
          return tx.user.update({
            where: { id },
            data: {
              email,
              password,
              isVerified,
              status,
              photoUrl,
              firstName,
              lastName,
              gender,
              ci,
              phone,
              roleId,
              termsAccepted,
              termsAcceptedAt,
              failedLoginAttempts,
              firstFailedLoginAt,
              lockedUntil,
              twoFactorEnabled,
              twoFactorSecret,
              birthDate: data.birthDate ? new Date(data.birthDate) : undefined,
            },
            include: { role: true, verificationDocuments: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
      return UsuarioMapper.toDomain(user);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException(`Usuario con ID ${id} no existe.`);
      throw error;
    }
  }

  async delete(
    id: string,
    actor?: UsuarioMutationActor,
  ): Promise<UsuarioEntity> {
    try {
      const user = await this.prisma.$transaction(
        async (tx) => {
          await this.protectSuperAdmin(tx, id, {}, true, actor);
          await assertNoReservationHistory(tx, 'usuario', id);
          return tx.user.delete({
            where: { id },
            include: { role: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
      return UsuarioMapper.toDomain(user);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException(`Usuario con ID ${id} no existe.`);
      rethrowHistoryDeleteError(error);
    }
  }
  private async protectSuperAdmin(
    tx: Prisma.TransactionClient,
    id: string,
    data: Partial<UsuarioEntity>,
    deleting: boolean,
    actor?: UsuarioMutationActor,
  ): Promise<void> {
    // Serialize administrative mutations across all API processes, without schema changes.
    // Internal authentication updates that cannot remove an administrator need no global lock.
    if (
      !actor &&
      !deleting &&
      data.roleId === undefined &&
      data.status === undefined &&
      data.isVerified === undefined
    )
      return;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(74110321)::text`;
    const target = await tx.user.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!target) throw new NotFoundException('Usuario no encontrado.');
    if (target.role.name !== 'SUPER_ADMIN') return;
    if (actor) {
      const requester = actor.userId
        ? await tx.user.findUnique({
            where: { id: actor.userId },
            include: { role: true },
          })
        : null;
      if (
        requester?.role.name !== 'SUPER_ADMIN' ||
        requester.status !== 'ACTIVE' ||
        !requester.isVerified
      ) {
        throw new ForbiddenException(
          'Solo un superadministrador activo puede modificar una cuenta SUPER_ADMIN.',
        );
      }
    }
    const removesAccess =
      deleting ||
      (data.roleId !== undefined && data.roleId !== target.roleId) ||
      (data.status !== undefined && data.status !== 'ACTIVE') ||
      data.isVerified === false;
    if (target.status === 'ACTIVE' && target.isVerified && removesAccess) {
      const activeCount = await tx.user.count({
        where: {
          role: { name: 'SUPER_ADMIN' },
          status: 'ACTIVE',
          isVerified: true,
        },
      });
      if (activeCount <= 1)
        throw new ConflictException(
          'No se puede eliminar, desactivar ni cambiar el rol del último superadministrador activo.',
        );
    }
  }
}
