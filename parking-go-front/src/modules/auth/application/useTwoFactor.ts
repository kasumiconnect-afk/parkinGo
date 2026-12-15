import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { twoFactorRepository } from '../infrastructure/HttpTwoFactorRepository';
import { HttpAuthRepository } from '../infrastructure/HttpAuthRepository';
import { LoginUseCase } from './LoginUseCase';
import { canManageTwoFactor } from '../domain/TwoFactor';
import { useAuthStore } from '../../../store/useAuthStore';

const loginUseCase = new LoginUseCase(new HttpAuthRepository());
export const useLoginMutation = () => useMutation({ mutationFn: ({ email, password }: { email: string; password: string }) => loginUseCase.execute(email, password), gcTime: 0 });
export const useVerifyTwoFactorMutation = () => useMutation({ mutationFn: ({ challengeToken, code }: { challengeToken: string; code: string }) => twoFactorRepository.verify(challengeToken, code), gcTime: 0 });

export function useTwoFactorManagement() {
  const user = useAuthStore(state => state.user);
  const client = useQueryClient();
  const key = ['two-factor-status', user?.id];
  const status = useQuery({ queryKey: key, queryFn: () => twoFactorRepository.status(user!.id!), enabled: Boolean(user?.id) && canManageTwoFactor(user?.role), staleTime: 0, retry: 1 });
  const setup = useMutation({ mutationFn: () => twoFactorRepository.setup(), gcTime: 0 });
  const changed = (enabled: boolean) => {
    client.setQueryData(key, enabled);
    useAuthStore.getState().updateUserProfile({ twoFactorEnabled: enabled });
    setup.reset();
  };
  const enable = useMutation({ mutationFn: (code: string) => twoFactorRepository.enable(code), onSuccess: () => changed(true), gcTime: 0 });
  const disable = useMutation({ mutationFn: ({ password, code }: { password: string; code: string }) => twoFactorRepository.disable(password, code), onSuccess: () => changed(false), gcTime: 0 });
  return { status, setup, enable, disable };
}
