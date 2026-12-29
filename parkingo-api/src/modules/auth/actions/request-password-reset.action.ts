import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { MailerService } from '../../mailer/mailer.service.js';
import { PasswordRecoveryRepository } from '../repositories/password-recovery.repository.js';
import { PasswordResetTokenService } from '../services/password-reset-token.service.js';
import type { RequestPasswordResetDto } from '../dto/password-recovery.dto.js';

export const RESET_REQUEST_MESSAGE =
  'Si el correo corresponde a una cuenta activa y verificada, recibirás un enlace para cambiar tu contraseña. Revisa también la carpeta de spam.';

@Injectable()
export class RequestPasswordResetAction {
  private readonly logger = new Logger(RequestPasswordResetAction.name);
  private readonly cooldowns = new Map<string, number>();
  private deliveries = 0;
  constructor(
    private readonly accounts: PasswordRecoveryRepository,
    private readonly tokens: PasswordResetTokenService,
    private readonly mailer: MailerService,
  ) {}
  async execute(
    dto: RequestPasswordResetDto,
  ): Promise<{ success: boolean; message: string }> {
    const started = Date.now();
    const key = createHash('sha256')
      .update(dto.email.trim().toLowerCase())
      .digest('hex');
    for (const [entry, until] of this.cooldowns)
      if (until <= started) this.cooldowns.delete(entry);
    const cooling = this.cooldowns.has(key) || this.cooldowns.size >= 10_000;
    if (!cooling) this.cooldowns.set(key, started + 60_000);
    if (!cooling && this.deliveries < 20) {
      this.deliveries++;
      // La respuesta pública no espera al proveedor SMTP ni revela su latencia.
      void this.deliver(dto.email.trim().toLowerCase()).finally(() => {
        this.deliveries--;
      });
    }
    await setTimeout(Math.max(0, 750 - (Date.now() - started)));
    return { success: true, message: RESET_REQUEST_MESSAGE };
  }
  private async deliver(email: string): Promise<void> {
    try {
      const account = await this.accounts.findByEmail(email);
      if (account?.isVerified && account.status === 'ACTIVE') {
        const link = await this.tokens.create(account);
        const sent = await this.mailer.sendPasswordResetEmail(
          account.email,
          account.firstName,
          link,
        );
        if (!sent)
          this.logger.warn(
            'No se pudo entregar un correo de recuperación. Revisar el servicio de correo.',
          );
      }
    } catch {
      // No registrar enlaces, tokens, contraseñas ni respuestas del proveedor SMTP.
      this.logger.error('No se pudo procesar una solicitud de recuperación.');
    }
  }
}
