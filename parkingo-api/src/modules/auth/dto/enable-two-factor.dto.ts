// src/modules/auth/dto/enable-two-factor.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class EnableTwoFactorDto {
    @ApiProperty({
        description: 'Código TOTP de 6 dígitos generado por la aplicación autenticadora',
        example: '123456',
    })
    @IsString()
    @IsNotEmpty({ message: 'El código de verificación es obligatorio.' })
    @Matches(/^\d{6}$/, { message: 'El código debe contener exactamente 6 dígitos numéricos.' })
    code: string;
}
