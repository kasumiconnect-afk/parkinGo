import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { RegisterAuthAction } from '../actions/register-auth.action.js';
import { LoginAuthAction } from '../actions/login-auth.action.js';
import { VerifyOtpAuthAction } from '../actions/verify-otp-auth.action.js';
import { ResendOtpAuthAction } from '../actions/resend-otp-auth.action.js';
import { SetupTwoFactorAuthAction } from '../actions/setup-two-factor-auth.action.js';
import { EnableTwoFactorAuthAction } from '../actions/enable-two-factor-auth.action.js';
import { VerifyTwoFactorLoginAction } from '../actions/verify-two-factor-login.action.js';
import { DisableTwoFactorAuthAction } from '../actions/disable-two-factor-auth.action.js';
import { RequestPasswordResetAction } from '../actions/request-password-reset.action.js';
import { ResetPasswordAction } from '../actions/reset-password.action.js';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: RegisterAuthAction, useValue: {} },
        { provide: LoginAuthAction, useValue: {} },
        { provide: VerifyOtpAuthAction, useValue: {} },
        { provide: ResendOtpAuthAction, useValue: {} },
        { provide: SetupTwoFactorAuthAction, useValue: {} },
        { provide: EnableTwoFactorAuthAction, useValue: {} },
        { provide: VerifyTwoFactorLoginAction, useValue: {} },
        { provide: DisableTwoFactorAuthAction, useValue: {} },
        { provide: RequestPasswordResetAction, useValue: {} },
        { provide: ResetPasswordAction, useValue: {} },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});

