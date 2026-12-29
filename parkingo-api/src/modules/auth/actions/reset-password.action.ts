import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PasswordRecoveryRepository } from '../repositories/password-recovery.repository.js';
import {
  INVALID_RESET_LINK,
  PasswordResetTokenService,
} from '../services/password-reset-token.service.js';
import { JwtStrategy } from '../strategies/jwt.strategy.js';
import type { ResetPasswordDto } from '../dto/password-recovery.dto.js';

@Injectable()
export class ResetPasswordAction {
  constructor(
    private readonly accounts: PasswordRecoveryRepository,
    private readonly tokens: PasswordResetTokenService,
    private readonly sessions: JwtStrategy,
  ) {}
  async execute(
    dto: ResetPasswordDto,
  ): Promise<{ success: boolean; message: string }> {
    if (dto.password.length < 8 || Buffer.byteLength(dto.password, 'utf8') > 72)
      throw new BadRequestException(
        'La contraseña debe tener al menos 8 caracteres y no superar 72 bytes.',
      );
    const account = await this.accounts.findById(
      this.tokens.subject(dto.token),
    );
    if (!account || !account.isVerified || account.status !== 'ACTIVE')
      throw new BadRequestException(INVALID_RESET_LINK);
    await this.tokens.verify(dto.token, account);
    if (await bcrypt.compare(dto.password, account.password))
      throw new BadRequestException(
        'Elige una contraseña distinta de la actual.',
      );
    const password = await bcrypt.hash(dto.password, 10);
    // Revalidar el tiempo después del trabajo de bcrypt y antes de consumirlo.
    await this.tokens.verify(dto.token, account);
    if (!(await this.accounts.replacePassword(account, password)))
      throw new BadRequestException(INVALID_RESET_LINK);
    this.sessions.invalidateUser(account.id);
    return {
      success: true,
      message:
        'Tu contraseña fue actualizada. Inicia sesión con la nueva contraseña.',
    };
  }
}
