import { VerificationDocumentMiddleware } from './middleware/verification-document.middleware.js';
import { AuthorizeVerificationDocumentAction } from './actions/authorize-verification-document.action.js';
// src/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../database/prisma/prisma.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { LoginAuthAction } from './actions/login-auth.action.js';
import { RegisterAuthAction } from './actions/register-auth.action.js';
import { ResendOtpAuthAction } from './actions/resend-otp-auth.action.js';
import { VerifyOtpAuthAction } from './actions/verify-otp-auth.action.js';
import { SetupTwoFactorAuthAction } from './actions/setup-two-factor-auth.action.js';
import { EnableTwoFactorAuthAction } from './actions/enable-two-factor-auth.action.js';
import { VerifyTwoFactorLoginAction } from './actions/verify-two-factor-login.action.js';
import { DisableTwoFactorAuthAction } from './actions/disable-two-factor-auth.action.js';
import { AuthController } from './controllers/auth.controller.js';
import { LoginLockoutService } from './services/login-lockout.service.js';
import { TotpService } from './services/totp.service.js';
import { EmailVerificationTokenRepository } from './repositories/email-verification-token.repository.js';
import { PrismaEmailVerificationTokenRepository } from './repositories/prisma-email-verification-token.repository.js';
import { PrismaVerificationDocumentRepository } from './repositories/prisma-verification-document.repository.js';
import { VerificationDocumentRepository } from './repositories/verification-document.repository.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { DocumentedPartnerStrategy } from './strategies/verification/documented-partner.strategy.js';
import { StandardDriverStrategy } from './strategies/verification/standard-driver.strategy.js';
import { UserVerificationContext } from './strategies/verification/user-verification.context.js';
import { UserVerificationStrategyResolver } from './strategies/verification/user-verification-strategy.resolver.js';
import { RequestPasswordResetAction } from './actions/request-password-reset.action.js';
import { ResetPasswordAction } from './actions/reset-password.action.js';
import { PasswordResetTokenService } from './services/password-reset-token.service.js';
import { PasswordRecoveryRepository } from './repositories/password-recovery.repository.js';
import { PrismaPasswordRecoveryRepository } from './repositories/prisma-password-recovery.repository.js';

@Module({
    imports: [
        UsuariosModule,
        RolesModule,
        PrismaModule,
        JwtModule.registerAsync({
            global: true,
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: async (configService: ConfigService) => ({
                secret: configService.get<string>('JWT_SECRET'),
                signOptions: { expiresIn: '1d' },
            }),
        }),
    ],
    controllers: [AuthController],
    providers: [
        VerificationDocumentMiddleware,
        AuthorizeVerificationDocumentAction,
        RegisterAuthAction,
        RequestPasswordResetAction,
        ResetPasswordAction,
        PasswordResetTokenService,
        { provide: PasswordRecoveryRepository, useClass: PrismaPasswordRecoveryRepository },
        LoginAuthAction,
        VerifyOtpAuthAction,
        ResendOtpAuthAction,
        SetupTwoFactorAuthAction,
        EnableTwoFactorAuthAction,
        VerifyTwoFactorLoginAction,
        DisableTwoFactorAuthAction,
        LoginLockoutService,
        TotpService,
        StandardDriverStrategy,
        DocumentedPartnerStrategy,
        UserVerificationStrategyResolver,
        UserVerificationContext,
        {
            provide: EmailVerificationTokenRepository,
            useClass: PrismaEmailVerificationTokenRepository,
        },
        {
            provide: VerificationDocumentRepository,
            useClass: PrismaVerificationDocumentRepository,
        },
        JwtStrategy,
    ],
    exports: [EmailVerificationTokenRepository, VerificationDocumentRepository],
})
export class AuthModule {}
