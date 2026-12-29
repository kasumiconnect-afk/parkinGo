import { useMutation } from "@tanstack/react-query";
import { HttpPasswordRecoveryRepository } from "../infrastructure/HttpPasswordRecoveryRepository";
import type { ResetPasswordInput } from "../domain/PasswordRecovery";

const repository = new HttpPasswordRecoveryRepository();
export const useRequestPasswordReset = () =>
  useMutation({
    mutationFn: (email: string) => repository.request(email),
    retry: false,
    gcTime: 0,
  });
export const useResetPassword = () =>
  useMutation({
    mutationFn: (input: ResetPasswordInput) => repository.reset(input),
    retry: false,
    gcTime: 0,
  });
