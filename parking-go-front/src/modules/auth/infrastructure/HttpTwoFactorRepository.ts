import { parkingoApi } from '../../../core/api/parkingoApi';
import type { TwoFactorRepository, TwoFactorSetup } from '../domain/TwoFactor';
import type { User } from '../domain/User';
import type { ApiResponse, LoginResponseData } from '../data/auth.dto';
import { AuthMapper } from '../data/auth.mapper';

class HttpTwoFactorRepository implements TwoFactorRepository {
  async status(userId: string): Promise<boolean> {
    const response = await parkingoApi.get<{ data: { user: { twoFactorEnabled: boolean } } }>(`/usuarios/${userId}`);
    const enabled = response.data.data.user.twoFactorEnabled;
    if (typeof enabled !== 'boolean') throw new Error('No se pudo consultar el estado del segundo factor.');
    return enabled;
  }
  async setup(): Promise<TwoFactorSetup> {
    return (await parkingoApi.post<ApiResponse<TwoFactorSetup>>('/auth/2fa/setup')).data.data;
  }
  async enable(code: string): Promise<void> { await parkingoApi.post<ApiResponse<{ twoFactorEnabled: boolean }>>('/auth/2fa/enable', { code }); }
  async disable(password: string, code: string): Promise<void> { await parkingoApi.post<ApiResponse<{ twoFactorEnabled: boolean }>>('/auth/2fa/disable', { password, code }); }
  async verify(challengeToken: string, code: string): Promise<User> {
    const result = (await parkingoApi.post<ApiResponse<LoginResponseData>>('/auth/2fa/verify', { challengeToken, code })).data.data;
    if (!result.token || !result.user) throw new Error('No se recibió una sesión válida.');
    return AuthMapper.loginResponseToDomain(result);
  }
}
export const twoFactorRepository: TwoFactorRepository = new HttpTwoFactorRepository();
