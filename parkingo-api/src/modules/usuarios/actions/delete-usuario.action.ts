import { ForbiddenException, Injectable } from '@nestjs/common';
import { UsuarioRepository } from '../repositories/usuario.repository.js';

@Injectable()
export class DeleteUsuarioAction {
  constructor(private readonly usuarioRepository: UsuarioRepository) {}

  async execute(
    id: string,
    requestingUserId?: string,
    requestingRoleName?: string,
  ) {
    const currentUser = await this.usuarioRepository.findById(id);

    const normalizedRole = (requestingRoleName ?? '').trim().toUpperCase();
    if (
      currentUser.role?.name === 'SUPER_ADMIN' &&
      normalizedRole !== 'SUPER_ADMIN'
    ) {
      throw new ForbiddenException(
        'Solo un superadministrador puede eliminar una cuenta SUPER_ADMIN.',
      );
    }
    if (
      !['SUPER_ADMIN', 'GENERAL_ADMIN', 'PARKING_ADMIN'].includes(
        normalizedRole,
      )
    ) {
      throw new ForbiddenException('No tienes permiso para eliminar usuarios.');
    }
    if (normalizedRole === 'HOST') {
      throw new ForbiddenException(
        'El rol Anfitrión no tiene permiso para eliminar operadores.',
      );
    }

    if (normalizedRole === 'PARKING_ADMIN') {
      if (currentUser.createdById !== requestingUserId) {
        throw new ForbiddenException(
          'No tienes permiso para eliminar este operador.',
        );
      }
    }

    return this.usuarioRepository.delete(id, {
      userId: requestingUserId,
      roleName: normalizedRole,
    });
  }
}
