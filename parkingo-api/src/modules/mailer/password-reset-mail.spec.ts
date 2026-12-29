import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
const mocks = vi.hoisted(() => ({ smtp: vi.fn(), resend: vi.fn() }));
vi.mock('nodemailer', () => ({
  default: { createTransport: () => ({ sendMail: mocks.smtp }) },
}));
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: mocks.resend };
  },
}));
import { MailerService } from './mailer.service.js';

describe('Correo de recuperación', () => {
  it('envía el OTP por SMTP sin escribir el código en ningún registro', async () => {
    const logs=vi.spyOn(Logger.prototype,'log'),warns=vi.spyOn(Logger.prototype,'warn'),errors=vi.spyOn(Logger.prototype,'error');
    try {
      mocks.smtp.mockResolvedValue({accepted:['driver@example.com']});
      const service=new MailerService(new ConfigService({SMTP_USER:'test@example.com',SMTP_PASS:'fake'}));
      expect(await service.sendOtpVerificationEmail('driver@example.com','Conductor','682491')).toBe(true);
      expect(mocks.smtp.mock.calls.at(-1)?.[0]).toMatchObject({subject:expect.stringContaining('682491'),html:expect.stringContaining('682491')});
      mocks.smtp.mockRejectedValueOnce(new Error('Proveedor devolvió 682491'));
      expect(await service.sendOtpVerificationEmail('driver@example.com','Conductor','682491')).toBe(false);
      expect(JSON.stringify([...logs.mock.calls,...warns.mock.calls,...errors.mock.calls])).not.toContain('682491');
    } finally {logs.mockRestore();warns.mockRestore();errors.mockRestore();}
  });
  it('sin proveedor no simula envío de OTP ni lo muestra',async()=>{
    const logs=vi.spyOn(Logger.prototype,'log'),warns=vi.spyOn(Logger.prototype,'warn');
    try{const service=new MailerService(new ConfigService({}));expect(await service.sendOtpVerificationEmail('driver@example.com','Conductor','682491')).toBe(false);expect(JSON.stringify([...logs.mock.calls,...warns.mock.calls])).not.toContain('682491');}finally{logs.mockRestore();warns.mockRestore();}
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it('sin proveedor no simula entrega', async () => {
    const service = new MailerService(new ConfigService({}));
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        'Driver',
        'https://example.com/auth#token=test',
      ),
    ).toBe(false);
    expect(mocks.smtp).not.toHaveBeenCalled();
    expect(mocks.resend).not.toHaveBeenCalled();
  });
  it('SMTP recibe enlace en texto y HTML escapado, con vigencia y sin contraseña', async () => {
    mocks.smtp.mockResolvedValue({ accepted: ['driver@example.com'] });
    const service = new MailerService(
      new ConfigService({
        SMTP_USER: 'test@example.com',
        SMTP_PASS: 'fake-test-password',
      }),
    );
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        '<script>name</script>',
        'https://example.com/auth#token=test',
      ),
    ).toBe(true);
    const body = mocks.smtp.mock.calls[0][0] as {
      html: string;
      text: string;
      from: string;
    };
    expect(body.html).not.toContain('<script>');
    expect(body.html).toContain('&lt;script&gt;');
    expect(body.text).toContain('#token=test');
    expect(body.html).toContain('15 minutos');
    expect(body.from).toContain('test@example.com');
    expect(JSON.stringify(body)).not.toContain('fake-test-password');
  });
  it('SMTP rechazado o desconectado no informa entrega', async () => {
    const service = new MailerService(
      new ConfigService({ SMTP_USER: 'test@example.com', SMTP_PASS: 'fake' }),
    );
    mocks.smtp.mockResolvedValueOnce({ accepted: [] });
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        'Driver',
        'test',
      ),
    ).toBe(false);
    mocks.smtp.mockRejectedValueOnce(new Error('offline'));
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        'Driver',
        'test',
      ),
    ).toBe(false);
  });
  it('Resend usa la misma plantilla y reconoce errores del proveedor', async () => {
    const service = new MailerService(
      new ConfigService({ RESEND_API_KEY: 're_test_only' }),
    );
    mocks.resend.mockResolvedValueOnce({ data: { id: 'test' }, error: null });
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        'Driver',
        'test',
      ),
    ).toBe(true);
    mocks.resend.mockResolvedValueOnce({
      data: null,
      error: { message: 'offline' },
    });
    expect(
      await service.sendPasswordResetEmail(
        'driver@example.com',
        'Driver',
        'test',
      ),
    ).toBe(false);
  });
});
