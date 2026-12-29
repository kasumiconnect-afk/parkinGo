import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtStrategy, type JwtPayload } from '../strategies/jwt.strategy.js';
import { VerificationDocumentRepository } from '../repositories/verification-document.repository.js';

@Injectable()
export class AuthorizeVerificationDocumentAction {
  constructor(
    private readonly jwt: JwtService,
    private readonly sessions: JwtStrategy,
    private readonly documents: VerificationDocumentRepository,
  ) {}

  async execute(bearerToken: string, fileUrl: string): Promise<void> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(bearerToken);
    } catch {
      throw new UnauthorizedException('Sesión inválida o expirada.');
    }
    // Mismas reglas de sesión, con lectura actual para documentos sensibles.
    const user = await this.sessions.validateFresh(payload);
    const document = await this.documents.findByFileUrl(fileUrl);
    if (!document) throw new NotFoundException('Documento no encontrado.');
    if (
      document.userId !== user.userId &&
      !['SUPER_ADMIN', 'GENERAL_ADMIN'].includes(user.roleName)
    ) {
      throw new ForbiddenException(
        'No tienes permiso para consultar este documento.',
      );
    }
  }
}
