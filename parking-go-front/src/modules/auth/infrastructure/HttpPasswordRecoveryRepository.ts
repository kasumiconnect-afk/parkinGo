import { parkingoApi } from "../../../core/api/parkingoApi";
import type {
  PasswordRecoveryRepository,
  PasswordRecoveryResult,
  ResetPasswordInput,
} from "../domain/PasswordRecovery";

export class HttpPasswordRecoveryRepository implements PasswordRecoveryRepository {
  async request(email: string): Promise<PasswordRecoveryResult> {
    const response = await parkingoApi.post<PasswordRecoveryResult>(
      "/auth/forgot-password",
      { email: email.trim().toLowerCase() },
    );
    return response.data;
  }
  async reset(input: ResetPasswordInput): Promise<PasswordRecoveryResult> {
    const response = await parkingoApi.post<PasswordRecoveryResult>(
      "/auth/reset-password",
      input,
    );
    return response.data;
  }
}
