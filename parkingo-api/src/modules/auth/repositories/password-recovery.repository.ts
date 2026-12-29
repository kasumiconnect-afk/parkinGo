export interface PasswordRecoveryAccount {
  id: string;
  email: string;
  firstName: string;
  password: string;
  status: string;
  isVerified: boolean;
}

export abstract class PasswordRecoveryRepository {
  abstract findByEmail(email: string): Promise<PasswordRecoveryAccount | null>;
  abstract findById(id: string): Promise<PasswordRecoveryAccount | null>;
  abstract replacePassword(
    account: PasswordRecoveryAccount,
    password: string,
  ): Promise<boolean>;
}
