// src/modules/auth/services/totp.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    createCipheriv,
    createDecipheriv,
    createHash,
    createHmac,
    randomBytes,
    timingSafeEqual,
} from 'node:crypto';
import QRCode from 'qrcode';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

@Injectable()
export class TotpService {
    private readonly encryptionKey: Buffer;

    constructor(configService?: ConfigService) {
        const rawSecret =
            configService?.get<string>('TWO_FACTOR_ENCRYPTION_KEY') ||
            configService?.get<string>('JWT_SECRET') ||
            process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.JWT_SECRET;
        if (!rawSecret) throw new Error('Configura una clave segura para el segundo factor.');
        this.encryptionKey = createHash('sha256').update(rawSecret).digest();
    }

    /**
     * Genera un secreto criptográfico aleatorio de 160 bits codificado en Base32 (RFC 4648).
     */
    generateSecret(byteLength = 20): string {
        return this.encodeBase32(randomBytes(byteLength));
    }

    /**
     * Cifra el secreto TOTP con AES-256-GCM antes de persistirlo en la base de datos.
     */
    encryptSecret(plainSecret: string): string {
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
        const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
        const authTag = cipher.getAuthTag();
        return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
    }

    /**
     * Descifra el secreto TOTP almacenado en formato AES-256-GCM.
     */
    decryptSecret(encryptedPayload: string): string {
        const parts = encryptedPayload.split(':');
        if (parts.length !== 3) {
            throw new Error('Formato inválido de secreto 2FA cifrado.');
        }
        const [ivHex, authTagHex, cipherHex] = parts;
        const decipher = createDecipheriv(
            'aes-256-gcm',
            this.encryptionKey,
            Buffer.from(ivHex, 'hex'),
        );
        decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(cipherHex, 'hex')),
            decipher.final(),
        ]);
        return decrypted.toString('utf8');
    }

    /**
     * Construye el URI estándar otpauth:// compatible con Google Authenticator, Authy y Microsoft Authenticator.
     */
    buildOtpAuthUrl(email: string, plainSecret: string, issuer = 'ParkinGo'): string {
        const encodedIssuer = encodeURIComponent(issuer);
        const encodedLabel = `${encodedIssuer}:${encodeURIComponent(email)}`;
        return `otpauth://totp/${encodedLabel}?secret=${plainSecret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
    }

    /**
     * Genera la imagen QR en formato Data URL para escanear con la aplicación autenticadora.
     */
    async generateQrDataUrl(otpAuthUrl: string): Promise<string> {
        return QRCode.toDataURL(otpAuthUrl);
    }

    /**
     * Calcula el código TOTP de 6 dígitos según RFC 6238 / RFC 4226 (HMAC-SHA1, paso de 30s).
     */
    generateCode(
        plainSecret: string,
        timestampMs: number = Date.now(),
        stepSeconds = 30,
        digits = 6,
    ): string {
        const counter = Math.floor(timestampMs / 1000 / stepSeconds);
        const counterBuffer = Buffer.alloc(8);
        counterBuffer.writeBigUInt64BE(BigInt(counter));

        const keyBuffer = this.decodeBase32(plainSecret);
        const hmac = createHmac('sha1', keyBuffer).update(counterBuffer).digest();

        const offset = hmac[hmac.length - 1] & 0x0f;
        const binaryCode =
            ((hmac[offset] & 0x7f) << 24) |
            ((hmac[offset + 1] & 0xff) << 16) |
            ((hmac[offset + 2] & 0xff) << 8) |
            (hmac[offset + 3] & 0xff);

        const otp = binaryCode % 10 ** digits;
        return otp.toString().padStart(digits, '0');
    }

    /**
     * Verifica un código TOTP de 6 dígitos en tiempo constante con tolerancia de ±window pasos de 30 segundos.
     */
    verifyCode(
        plainSecret: string,
        code: string,
        window = 1,
        timestampMs: number = Date.now(),
    ): boolean {
        const normalized = code.trim();
        if (!/^\d{6}$/.test(normalized)) {
            return false;
        }

        const providedBuffer = Buffer.from(normalized, 'utf8');
        for (let delta = -window; delta <= window; delta++) {
            const expected = this.generateCode(plainSecret, timestampMs + delta * 30_000);
            const expectedBuffer = Buffer.from(expected, 'utf8');
            if (
                providedBuffer.length === expectedBuffer.length &&
                timingSafeEqual(providedBuffer, expectedBuffer)
            ) {
                return true;
            }
        }
        return false;
    }

    private encodeBase32(buffer: Buffer): string {
        let bits = 0;
        let value = 0;
        let output = '';

        for (const byte of buffer) {
            value = (value << 8) | byte;
            bits += 8;
            while (bits >= 5) {
                output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
                bits -= 5;
            }
        }

        if (bits > 0) {
            output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
        }

        return output;
    }

    private decodeBase32(input: string): Buffer {
        const sanitized = input.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
        let bits = 0;
        let value = 0;
        const bytes: number[] = [];

        for (const char of sanitized) {
            const idx = BASE32_ALPHABET.indexOf(char);
            if (idx === -1) {
                throw new Error('Carácter inválido en secreto Base32.');
            }
            value = (value << 5) | idx;
            bits += 5;
            if (bits >= 8) {
                bytes.push((value >>> (bits - 8)) & 0xff);
                bits -= 8;
            }
        }

        return Buffer.from(bytes);
    }
}
