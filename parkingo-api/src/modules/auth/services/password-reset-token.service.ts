import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomUUID } from 'node:crypto';
import type { PasswordRecoveryAccount } from '../repositories/password-recovery.repository.js';

export const INVALID_RESET_LINK =
  'El enlace es inválido, venció o ya fue utilizado. Solicita uno nuevo.';

@Injectable()
export class PasswordResetTokenService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}
  private secret(account: PasswordRecoveryAccount): string {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret)
      throw new InternalServerErrorException(
        'La recuperación no está configurada.',
      );
    return createHmac('sha256', secret)
      .update(
        JSON.stringify([
          'password-reset',
          account.id,
          account.email,
          account.password,
        ]),
      )
      .digest('hex');
  }
  async create(account: PasswordRecoveryAccount): Promise<string> {
    const token = await this.jwt.signAsync(
      { purpose: 'PASSWORD_RESET' },
      {
        secret: this.secret(account),
        algorithm: 'HS256',
        subject: account.id,
        audience: 'parkingo:password-reset',
        issuer: 'parkingo',
        jwtid: randomUUID(),
        expiresIn: '15m',
      },
    );
    const configured =
      this.config.get<string>('PASSWORD_RESET_FRONTEND_URL') ||
      this.config.get<string>('FRONTEND_ORIGINS')?.split(',')[0]?.trim();
    const url = new URL(configured || 'http://localhost:5173');
    if (
      (url.protocol !== 'https:' &&
        !(
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        )) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/'
    ) {
      throw new InternalServerErrorException(
        'La dirección de recuperación no está configurada correctamente.',
      );
    }
    url.pathname = '/auth';
    url.searchParams.set('mode', 'reset-password');
    // El fragmento no se envía al servidor web ni se incluye en Referer.
    url.hash = new URLSearchParams({ token }).toString();
    return url.toString();
  }
  subject(token: string): string {
    try {
      const decoded: unknown = this.jwt.decode(token);
      if (
        typeof decoded === 'object' &&
        decoded !== null &&
        'sub' in decoded &&
        typeof decoded.sub === 'string' &&
        decoded.sub.length <= 64
      )
        return decoded.sub;
    } catch {
      /* Respuesta genérica para enlaces alterados. */
    }
    throw new BadRequestException(INVALID_RESET_LINK);
  }
  async verify(token: string, account: PasswordRecoveryAccount): Promise<void> {
    try {
      const payload = await this.jwt.verifyAsync<{ purpose?: string }>(token, {
        secret: this.secret(account),
        algorithms: ['HS256'],
        subject: account.id,
        audience: 'parkingo:password-reset',
        issuer: 'parkingo',
      });
      if (payload.purpose !== 'PASSWORD_RESET')
        throw new Error('Propósito inválido');
    } catch {
      throw new BadRequestException(INVALID_RESET_LINK);
    }
  }
}
