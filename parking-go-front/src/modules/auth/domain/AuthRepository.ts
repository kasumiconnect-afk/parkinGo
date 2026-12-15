import { type User } from './User';
import type { LoginResult } from './TwoFactor';

export interface AuthRepository {
    login(email: string, password: string): Promise<LoginResult>;
    register(user: Omit<User, 'isLoggedIn' | 'createdAt'> & { password: string }): Promise<User>;
    verifyOtp(email: string, code: string): Promise<User>;
    resendOtp(email: string): Promise<{ success: boolean; message: string }>;
}
