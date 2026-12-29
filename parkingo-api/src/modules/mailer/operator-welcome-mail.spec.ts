import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';

const smtp = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: smtp }) } }));
import { MailerService } from './mailer.service.js';

afterEach(() => vi.restoreAllMocks());

describe('Bienvenida de operadores en despliegue', () => {
  it('usa el origen configurado, escapa el contenido y no registra la contraseña', async () => {
    smtp.mockResolvedValue({ accepted: ['operator@example.com'] });
    const logs = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const service = new MailerService(new ConfigService({
      SMTP_USER: 'sender@example.com', SMTP_PASS: 'smtp-test-only',
      PASSWORD_RESET_FRONTEND_URL: 'https://parkingo.example.test',
    }));
    await service.sendOperatorWelcomeEmail('operator@example.com', '<b>Operador</b>', 'temporary-test-secret');
    const mail = smtp.mock.calls.at(-1)![0];
    expect(mail.html).toContain('https://parkingo.example.test/auth?mode=login');
    expect(mail.html).not.toContain('localhost');
    expect(mail.html).toContain('&lt;b&gt;Operador&lt;/b&gt;');
    expect(mail.html).toContain('temporary-test-secret');
    expect(JSON.stringify(logs.mock.calls)).not.toContain('temporary-test-secret');
  });

  it('usa FRONTEND_ORIGINS y no expone respuestas del proveedor con credenciales', async () => {
    const errors = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    smtp.mockRejectedValueOnce(new Error('temporary-test-secret'));
    const service = new MailerService(new ConfigService({
      SMTP_USER: 'sender@example.com', SMTP_PASS: 'smtp-test-only',
      FRONTEND_ORIGINS: 'https://parkingo.example.test,https://another.example',
    }));
    expect(await service.sendOperatorWelcomeEmail('operator@example.com', 'Operador', 'temporary-test-secret')).toBe(false);
    expect(smtp.mock.calls.at(-1)![0].html).toContain('https://parkingo.example.test/auth?mode=login');
    expect(JSON.stringify(errors.mock.calls)).not.toContain('temporary-test-secret');
  });
});
