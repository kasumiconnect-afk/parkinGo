// src/modules/auth/dto/disable-two-factor.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class DisableTwoFactorDto {
    @ApiProperty({
        description: 'Contraseña actual del administrador para confirmar la desactivación',
        example: 'PasswordSegura123!',
    })
    @IsString()
    @IsNotEmpty({ message: 'La contraseña actual es obligatoria.' })
    @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })
    password: string;

    @ApiProperty({
        description: 'Código TOTP de 6 dígitos generado por la aplicación autenticadora',
        example: '654321',
    })
    @IsString()
    @IsNotEmpty({ message: 'El código TOTP es obligatorio.' })
    @Matches(/^\d{6}$/, { message: 'El código TOTP debe contener exactamente 6 dígitos numéricos.' })
    code: string;
}
