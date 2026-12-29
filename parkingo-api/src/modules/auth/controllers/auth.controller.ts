// src/modules/auth/controllers/auth.controller.ts
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UploadedFile,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
    ApiBearerAuth,
    ApiBody,
    ApiConsumes,
    ApiOperation,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../decorators/current-user.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { DisableTwoFactorAuthAction } from '../actions/disable-two-factor-auth.action.js';
import { EnableTwoFactorAuthAction } from '../actions/enable-two-factor-auth.action.js';
import { LoginAuthAction } from '../actions/login-auth.action.js';
import { RegisterAuthAction } from '../actions/register-auth.action.js';
import { ResendOtpAuthAction } from '../actions/resend-otp-auth.action.js';
import { SetupTwoFactorAuthAction } from '../actions/setup-two-factor-auth.action.js';
import { VerifyOtpAuthAction } from '../actions/verify-otp-auth.action.js';
import { VerifyTwoFactorLoginAction } from '../actions/verify-two-factor-login.action.js';
import { DisableTwoFactorDto } from '../dto/disable-two-factor.dto.js';
import { EnableTwoFactorDto } from '../dto/enable-two-factor.dto.js';
import { LoginAuthDto } from '../dto/login-auth.dto.js';
import { RegisterAuthDto } from '../dto/register-auth.dto.js';
import { ResendOtpDto } from '../dto/resend-otp.dto.js';
import { VerifyOtpDto } from '../dto/verify-otp.dto.js';
import { VerifyTwoFactorLoginDto } from '../dto/verify-two-factor-login.dto.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { RolesGuard } from '../guards/roles.guard.js';

import type { UploadedDocumentFile } from '../strategies/verification/user-verification-strategy.interface.js';
import { RequestPasswordResetAction } from '../actions/request-password-reset.action.js';
import { ResetPasswordAction } from '../actions/reset-password.action.js';
import { RequestPasswordResetDto, ResetPasswordDto } from '../dto/password-recovery.dto.js';

interface AuthenticatedUser {
    userId: string;
    roleId: string;
    roleName: string;
    email?: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(
        private readonly registerAuthAction: RegisterAuthAction,
        private readonly loginAuthAction: LoginAuthAction,
        private readonly verifyOtpAuthAction: VerifyOtpAuthAction,
        private readonly resendOtpAuthAction: ResendOtpAuthAction,
        private readonly setupTwoFactorAuthAction: SetupTwoFactorAuthAction,
        private readonly enableTwoFactorAuthAction: EnableTwoFactorAuthAction,
        private readonly verifyTwoFactorLoginAction: VerifyTwoFactorLoginAction,
        private readonly disableTwoFactorAuthAction: DisableTwoFactorAuthAction,
        private readonly requestPasswordResetAction: RequestPasswordResetAction,
        private readonly resetPasswordAction: ResetPasswordAction,
    ) {}

    @Post('forgot-password')
    @HttpCode(HttpStatus.OK)
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    @ApiOperation({ summary: 'Solicitar enlace temporal de recuperación', description: 'Respuesta genérica; solo envía a cuentas activas y verificadas. El enlace no inicia sesión.' })
    requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
        return this.requestPasswordResetAction.execute(dto);
    }

    @Post('reset-password')
    @HttpCode(HttpStatus.OK)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @ApiOperation({ summary: 'Cambiar contraseña mediante enlace de 15 minutos y un solo uso' })
    resetPassword(@Body() dto: ResetPasswordDto) {
        return this.resetPasswordAction.execute(dto);
    }

    @ApiOperation({
        summary: 'Registrar un nuevo usuario',
        description:
            'Crea un nuevo usuario público con rol HOST, PARKING_ADMIN o DRIVER. Si el rol es HOST o PARKING_ADMIN, es obligatorio adjuntar documentación de verificación en PDF.',
    })
    @ApiResponse({ status: 201, description: 'Usuario registrado exitosamente. Requiere verificación OTP.' })
    @ApiResponse({ status: 400, description: 'Datos inválidos, dominio falso o falta de PDF requerido.' })
    @ApiResponse({ status: 409, description: 'El correo electrónico o número de documento ya está registrado.' })
    @ApiConsumes('multipart/form-data', 'application/json')
    @ApiBody({ type: RegisterAuthDto })
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @HttpCode(HttpStatus.CREATED)
    @UseInterceptors(FileInterceptor('document', { limits: { fileSize: 10 * 1024 * 1024 } }))
    @Post('register')
    register(
        @Body() dto: RegisterAuthDto,
        @UploadedFile() file?: UploadedDocumentFile,
    ) {
        return this.registerAuthAction.execute(dto, file);
    }

    @ApiOperation({
        summary: 'Iniciar sesión',
        description:
            'Autentica al usuario verificando contraseña, verificación de correo (isVerified), estado ACTIVE y bloqueo temporal por cuenta (5 intentos fallidos en 15 min bloquean por 15 min). Si la cuenta administrativa tiene 2FA activo, retorna challengeToken temporal.',
    })
    @ApiResponse({
        status: 200,
        description: 'Login exitoso (retorna JWT) o desafío de segundo factor (requiresTwoFactor=true con challengeToken).',
    })
    @ApiResponse({ status: 401, description: 'Credenciales inválidas, cuenta sin verificar correo o estado no activo.' })
    @ApiResponse({ status: 429, description: 'Cuenta bloqueada temporalmente por múltiples intentos fallidos.' })
    @ApiBody({ type: LoginAuthDto })
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @Post('login')
    login(@Body() dto: LoginAuthDto) {
        return this.loginAuthAction.execute(dto);
    }

    @ApiOperation({
        summary: 'Verificar código OTP de 6 dígitos',
        description:
            'Valida el código OTP recibido por correo y marca la cuenta como isVerified=true. Nunca emite sesión si la cuenta ya fue verificada previamente ni si su estado es PENDING_APPROVAL.',
    })
    @ApiResponse({ status: 200, description: 'Código verificado exitosamente.' })
    @ApiResponse({
        status: 400,
        description: 'Código incorrecto, expirado, límite de intentos superado o cuenta ya verificada previamente.',
    })
    @ApiBody({ type: VerifyOtpDto })
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @Post('verify-otp')
    verifyOtp(@Body() dto: VerifyOtpDto) {
        return this.verifyOtpAuthAction.execute(dto);
    }

    @ApiOperation({
        summary: 'Reenviar código OTP de verificación',
        description: 'Genera y envía un nuevo código de 6 dígitos al correo (cooldown de 60 segundos).',
    })
    @ApiResponse({ status: 200, description: 'Nuevo código OTP enviado exitosamente.' })
    @ApiResponse({ status: 400, description: 'Enfriamiento activo o cuenta ya verificada.' })
    @ApiResponse({ status: 429, description: 'Demasiadas solicitudes. Espere el tiempo de enfriamiento (cooldown) de 60 segundos.' })
    @ApiBody({ type: ResendOtpDto })
    @Throttle({ default: { limit: 2, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @Post('resend-otp')
    resendOtp(@Body() dto: ResendOtpDto) {
        return this.resendOtpAuthAction.execute(dto);
    }

    @ApiBearerAuth()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'GENERAL_ADMIN')
    @ApiOperation({
        summary: 'Iniciar configuración de 2FA (TOTP) para administradores',
        description:
            'Genera un secreto TOTP cifrado en reposo, el URI otpauth:// y el código QR en Data URL para enlazar con una aplicación autenticadora. Exclusivo para SUPER_ADMIN y GENERAL_ADMIN.',
    })
    @ApiResponse({ status: 200, description: 'Secreto TOTP y código QR generados exitosamente.' })
    @ApiResponse({ status: 400, description: 'El segundo factor (2FA) ya está habilitado.' })
    @ApiResponse({ status: 401, description: 'No autenticado o token JWT inválido.' })
    @ApiResponse({ status: 403, description: 'Acceso denegado. Exclusivo para administradores.' })
    @HttpCode(HttpStatus.OK)
    @Post('2fa/setup')
    setupTwoFactor(@CurrentUser() user: AuthenticatedUser) {
        return this.setupTwoFactorAuthAction.execute(user.userId);
    }

    @ApiBearerAuth()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'GENERAL_ADMIN')
    @ApiOperation({
        summary: 'Confirmar y habilitar 2FA (TOTP) para administradores',
        description:
            'Valida un código de 6 dígitos generado por la aplicación autenticadora y activa el segundo factor obligatorio en la cuenta administrativa.',
    })
    @ApiResponse({ status: 200, description: '2FA habilitado exitosamente.' })
    @ApiResponse({ status: 400, description: 'Código TOTP inválido, expirado o configuración previa ausente.' })
    @ApiResponse({ status: 401, description: 'No autenticado o token JWT inválido.' })
    @ApiResponse({ status: 403, description: 'Acceso denegado. Exclusivo para administradores.' })
    @ApiBody({ type: EnableTwoFactorDto })
    @HttpCode(HttpStatus.OK)
    @Post('2fa/enable')
    enableTwoFactor(@CurrentUser() user: AuthenticatedUser, @Body() dto: EnableTwoFactorDto) {
        return this.enableTwoFactorAuthAction.execute(user.userId, dto);
    }

    @ApiOperation({
        summary: 'Completar login administrativo mediante código 2FA (TOTP)',
        description:
            'Valida el challengeToken temporal recibido en /auth/login junto con el código de 6 dígitos de la aplicación autenticadora y emite el JWT de sesión definitivo.',
    })
    @ApiResponse({ status: 200, description: 'Verificación 2FA exitosa. Retorna token JWT de sesión.' })
    @ApiResponse({ status: 400, description: 'Payload de verificación inválido.' })
    @ApiResponse({ status: 401, description: 'Token de desafío o código TOTP inválido o expirado.' })
    @ApiResponse({ status: 429, description: 'Cuenta bloqueada temporalmente por múltiples intentos fallidos.' })
    @ApiBody({ type: VerifyTwoFactorLoginDto })
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @Post('2fa/verify')
    verifyTwoFactorLogin(@Body() dto: VerifyTwoFactorLoginDto) {
        return this.verifyTwoFactorLoginAction.execute(dto);
    }

    @ApiBearerAuth()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'GENERAL_ADMIN')
    @ApiOperation({
        summary: 'Deshabilitar 2FA (TOTP) de una cuenta administrativa',
        description:
            'Desactiva el segundo factor exigiendo confirmación de la contraseña actual y un código TOTP válido de 6 dígitos.',
    })
    @ApiResponse({ status: 200, description: '2FA deshabilitado exitosamente.' })
    @ApiResponse({ status: 400, description: 'Código TOTP inválido o 2FA no se encontraba habilitado.' })
    @ApiResponse({ status: 401, description: 'No autenticado o contraseña actual incorrecta.' })
    @ApiResponse({ status: 403, description: 'Acceso denegado. Exclusivo para administradores.' })
    @ApiBody({ type: DisableTwoFactorDto })
    @HttpCode(HttpStatus.OK)
    @Post('2fa/disable')
    disableTwoFactor(@CurrentUser() user: AuthenticatedUser, @Body() dto: DisableTwoFactorDto) {
        return this.disableTwoFactorAuthAction.execute(user.userId, dto);
    }
}
