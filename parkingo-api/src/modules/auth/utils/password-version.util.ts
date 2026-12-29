import { createHash } from 'node:crypto';

// Huella del hash bcrypt almacenado, nunca de la contraseña en texto plano.
export function passwordVersion(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('base64url');
}
