import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import { AppModule } from './app.module.js';
import { PrismaClientExceptionFilter } from './common/filters/prisma-client-exception.filter.js';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { VerificationDocumentMiddleware } from './modules/auth/middleware/verification-document.middleware.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Confiar en el proxy (Nginx, Cloudflare, etc.) para que el Throttler bloquee la IP real del usuario
  app.set('trust proxy', 1);

  // Habilitar CORS para permitir peticiones desde las direcciones del frontend (cargadas desde .env)
  const configuredOrigins = (process.env.FRONTEND_ORIGINS || process.env.CORS_ORIGINS)
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const allowedOrigins = configuredOrigins && configuredOrigins.length > 0
    ? configuredOrigins
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
      ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  const privateDocuments = app.get(VerificationDocumentMiddleware);
  app.use('/uploads/verification_documents', privateDocuments.use.bind(privateDocuments));
  // Servir únicamente directorios públicos. Nunca exponer la raíz que contiene documentos privados.
  for (const directory of ['estacionamientos', 'croquis', 'payment_qr']) {
    app.useStaticAssets(path.join(process.cwd(), 'uploads', directory), {
      prefix: '/uploads/' + directory,
    });
  }

  // Habilitar validaciones globales usando class-validator
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, // Remueve propiedades que no estén en el DTO
    forbidNonWhitelisted: true, // Lanza error si envían propiedades no definidas
    transform: true, // Transforma automáticamente los payloads a las instancias del DTO
  }));

  // Prefijo global para todos los endpoints de la API
  app.setGlobalPrefix('api');

  // Configurar Filtro Global de Errores de Prisma
  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new PrismaClientExceptionFilter(httpAdapter));

  // Configuración de Swagger / OpenAPI
  const config = new DocumentBuilder()
    .setTitle('ParkinGo API')
    .setDescription(
      'Documentación interactiva de la API modular de ParkinGo. Incluye gestión de usuarios, roles, empresas/tenants, parqueos, reservas con patrones GoF (Decorator y Strategy) y auditoría.',
    )
    .setVersion('1.0')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      name: 'Authorization',
      description: 'Ingrese su token JWT sin el prefijo Bearer',
      in: 'header',
    })
    .addTag('Auth', 'Autenticación, registro, despacho de OTP y verificación')
    .addTag('Usuarios', 'Gestión de usuarios y operadores')
    .addTag('Roles', 'Administración de roles y permisos del sistema')
    .addTag('Tenants', 'Registro y administración de empresas anfitrionas')
    .addTag('Estacionamientos', 'Gestión de parqueos, galerías fotográficas y catálogos públicos')
    .addTag('Admin Estacionamientos', 'Supervisión y aprobación de solicitudes de estacionamientos')
    .addTag('Croquis', 'Diseño arquitectónico y planos interactivos de niveles de estacionamiento')
    .addTag('Espacios', 'Administración de boxes y plazas de estacionamiento')
    .addTag('Niveles', 'Pisos y niveles de parqueo')
    .addTag('Tarifas', 'Esquema de tarifas por modalidad')
    .addTag('Servicios Extras', 'Servicios adicionales configurables (lavado, carga, etc.)')
    .addTag('Vehículos', 'Gestión de vehículos de conductores')
    .addTag('Reservas', 'Cotización dinámica, boletas, pagos y control de acceso en garita')
    .addTag('Calificaciones', 'Reseñas y valoraciones de usuarios sobre estacionamientos')
    .addTag('Reportes', 'KPIs, métricas financieras y analíticas del sistema')
    .addTag('Configuración', 'Términos, condiciones y parámetros del sistema')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
