import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import {
  PasswordRecoveryRepository,
  type PasswordRecoveryAccount,
} from './password-recovery.repository.js';

const accountSelect = {
  id: true,
  email: true,
  firstName: true,
  password: true,
  status: true,
  isVerified: true,
} as const;

@Injectable()
export class PrismaPasswordRecoveryRepository implements PasswordRecoveryRepository {
  constructor(private readonly prisma: PrismaService) {}
  findByEmail(email: string): Promise<PasswordRecoveryAccount | null> {
    return this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: accountSelect,
    });
  }
  findById(id: string): Promise<PasswordRecoveryAccount | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: accountSelect,
    });
  }
  async replacePassword(
    account: PasswordRecoveryAccount,
    password: string,
  ): Promise<boolean> {
    // Compare-and-swap: solo una petición puede consumir los enlaces de la contraseña anterior.
    const result = await this.prisma.user.updateMany({
      where: {
        id: account.id,
        email: account.email,
        password: account.password,
        status: 'ACTIVE',
        isVerified: true,
      },
      data: {
        password,
        failedLoginAttempts: 0,
        firstFailedLoginAt: null,
        lockedUntil: null,
      },
    });
    return result.count === 1;
  }
}
