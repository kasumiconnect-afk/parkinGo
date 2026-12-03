// src/modules/auth/dto/verify-two-factor-login.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyTwoFactorLoginDto {
    @ApiProperty({
        description: 'Token temporal de desafío (scope 2FA_PENDING) recibido al iniciar sesión',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    @IsString()
    @IsNotEmpty({ message: 'El token de desafío 2FA es obligatorio.' })
    challengeToken: string;

    @ApiProperty({
        description: 'Código TOTP de 6 dígitos generado por la aplicación autenticadora',
        example: '482910',
    })
    @IsString()
    @IsNotEmpty({ message: 'El código TOTP es obligatorio.' })
    @Matches(/^\d{6}$/, { message: 'El código TOTP debe contener exactamente 6 dígitos numéricos.' })
    code: string;
}
