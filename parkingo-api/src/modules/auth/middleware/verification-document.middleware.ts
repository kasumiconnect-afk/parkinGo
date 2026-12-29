import { HttpException, Injectable, type NestMiddleware } from '@nestjs/common';
import type { Request, Response } from 'express';
import path from 'node:path';
import { AuthorizeVerificationDocumentAction } from '../actions/authorize-verification-document.action.js';

@Injectable()
export class VerificationDocumentMiddleware implements NestMiddleware {
  constructor(
    private readonly authorize: AuthorizeVerificationDocumentAction,
  ) {}
  async use(req: Request, res: Response): Promise<void> {
    res.set({
      'Cache-Control': 'private, no-store',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.status(405).set('Allow', 'GET, HEAD').end();
      return;
    }
    // Nunca aceptar credenciales en URL: se registran en historiales y proxies.
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
    if (!match || 'token' in req.query) {
      res
        .status(401)
        .json({ message: 'Se requiere una sesión Bearer válida.' });
      return;
    }
    let filename: string;
    try {
      filename = decodeURIComponent(req.path).slice(1);
    } catch {
      res.status(404).end();
      return;
    }
    if (
      !filename ||
      /[/\\\x00]/.test(filename) ||
      filename === '.' ||
      filename === '..'
    ) {
      res.status(404).end();
      return;
    }
    try {
      await this.authorize.execute(
        match[1],
        '/uploads/verification_documents/' + filename,
      );
      res.type('application/pdf');
      res.sendFile(
        filename,
        {
          root: path.resolve(
            process.cwd(),
            'uploads',
            'verification_documents',
          ),
          dotfiles: 'deny',
          cacheControl: false,
          lastModified: false,
        },
        (error) => {
          if (error && !res.headersSent)
            res
              .status(
                (error as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 503,
              )
              .end();
        },
      );
    } catch (error: unknown) {
      const status = error instanceof HttpException ? error.getStatus() : 503;
      res
        .status(status)
        .json({
          message:
            status === 503
              ? 'No se pudo consultar el documento.'
              : (error as HttpException).message,
        });
    }
  }
}
