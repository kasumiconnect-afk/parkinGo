export interface PasswordRecoveryResult {
  success: boolean;
  message: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

export interface PasswordRecoveryRepository {
  request(email: string): Promise<PasswordRecoveryResult>;
  reset(input: ResetPasswordInput): Promise<PasswordRecoveryResult>;
}
