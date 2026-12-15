import type { User } from './User';

export type LoginResult = { kind: 'authenticated'; user: User } | { kind: 'two-factor'; challengeToken: string };
export interface TwoFactorSetup { secret: string; otpAuthUrl: string; qrCodeDataUrl: string; }
export interface TwoFactorRepository {
  status(userId: string): Promise<boolean>;
  setup(): Promise<TwoFactorSetup>;
  enable(code: string): Promise<void>;
  disable(password: string, code: string): Promise<void>;
  verify(challengeToken: string, code: string): Promise<User>;
}
export const canManageTwoFactor = (role?: string) => role === 'SUPER_ADMIN' || role === 'GENERAL_ADMIN';
