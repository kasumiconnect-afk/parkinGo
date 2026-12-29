import { feedbackError } from '../../../../core/utils/feedbackError';
import { useState } from 'react';
import { useAuthStore } from '../../../../store/useAuthStore';
import { showToast } from '../../../../core/utils/toastr';
import { useLoginMutation, useVerifyTwoFactorMutation } from '../../application/useTwoFactor';
import { authErrorMessage } from '../../application/authErrorMessage';
import { RegisterUseCase } from '../../application/RegisterUseCase';
import type { User } from '../../domain/User';
import { HttpAuthRepository } from '../../infrastructure/HttpAuthRepository';

const authRepository = new HttpAuthRepository();

const registerUseCase = new RegisterUseCase(authRepository);

export const useAuth = () => {
    const loginMutation = useLoginMutation();
    const verifyTwoFactorMutation = useVerifyTwoFactorMutation();
    const [challengeToken, setChallengeToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const loginState = useAuthStore(state => state.loginState);

    const login = async (email: string, password: string): Promise<User | null> => {
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const result = await loginMutation.mutateAsync({ email, password });
            loginMutation.reset();
            if (result.kind === 'two-factor') {
                if (useAuthStore.getState().isAuthenticated) useAuthStore.getState().logoutState();
                setChallengeToken(result.challengeToken);
                return null;
            }
            setChallengeToken(null);
            const user = result.user;
            if (user.token) {
                loginState(user, user.token);
            }
            setSuccess('¡Inicio de sesión exitoso! Redirigiendo a tu panel...');
            showToast.success('¡Bienvenido de nuevo! Redirigiendo a tu panel...', 'Acceso');
            return user;
        } catch (err: unknown) {
            const e = err as Error;
            const message = e.message || 'Error al iniciar sesión';
            setError(message);
            showToast.error(feedbackError(err, 'No se pudo completar la operación. Revisa los datos e inténtalo nuevamente.'), 'Acceso');
            return null;
        } finally {
            loginMutation.reset();
            setLoading(false);
        }
    };

    const verifyTwoFactor = async (code: string): Promise<User | null> => {
        if (!challengeToken) return null;
        setLoading(true); setError(''); setSuccess('');
        try {
            const user = await verifyTwoFactorMutation.mutateAsync({ challengeToken, code });
            verifyTwoFactorMutation.reset();
            if (!user.token) throw new Error('No se recibió una sesión válida.');
            loginState(user, user.token);
            setChallengeToken(null);
            setSuccess('Verificación completada. Redirigiendo…');
            return user;
        } catch (err: unknown) {
            setError(authErrorMessage(err, 'Código inválido o vencido. Puedes volver a iniciar sesión.'));
            return null;
        } finally { verifyTwoFactorMutation.reset(); setLoading(false); }
    };

    const register = async (userData: Omit<User, 'isLoggedIn' | 'createdAt'> & { password: string }): Promise<User | null> => {
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const user = await registerUseCase.execute(userData);
            if (user.token) {
                loginState(user, user.token);
            }
            setSuccess('¡Cuenta registrada con éxito! Ingresa el código de verificación enviado a tu correo.');
            return user;
        } catch (err: unknown) {
            const e = err as Error;
            setError(e.message || 'Error al registrar usuario');
            return null;
        } finally {
            setLoading(false);
        }
    };

    const verifyOtp = async (email: string, code: string): Promise<User | null> => {
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const user = await authRepository.verifyOtp(email, code);
            if (user.token) {
                loginState(user, user.token);
                setSuccess('¡Correo verificado con éxito! Redirigiendo a tu panel...');
            } else {
                const pendingMessage =
                    '¡Correo verificado con éxito! Tu cuenta está siendo revisada por un administrador. Una vez aprobada, se te permitirá el acceso.';
                setSuccess(pendingMessage);
                showToast.success(pendingMessage, 'Acceso');
            }
            return user;
        } catch (err: unknown) {
            const e = err as Error;
            setError(e.message || 'Error al verificar el código');
            return null;
        } finally {
            setLoading(false);
        }
    };

    const resendOtp = async (email: string): Promise<boolean> => {
        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const res = await authRepository.resendOtp(email);
            setSuccess(res.message);
            return true;
        } catch (err: unknown) {
            const e = err as Error;
            setError(e.message || 'Error al reenviar el código');
            return false;
        } finally {
            setLoading(false);
        }
    };

    const { user, isAuthenticated, logoutState } = useAuthStore();

    const logout = () => {
        logoutState();
    };

    return {
        login,
        challengeToken, verifyTwoFactor,
        cancelTwoFactor: () => { setChallengeToken(null); setError(''); setSuccess(''); verifyTwoFactorMutation.reset(); },
        register,
        verifyOtp,
        resendOtp,
        logout,
        user,
        isAuthenticated,
        loading,
        error,
        success,
        setError,
        setSuccess,
    };
};
