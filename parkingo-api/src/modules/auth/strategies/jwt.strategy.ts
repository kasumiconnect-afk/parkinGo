import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RoleRepository } from '../../roles/repositories/role.repository.js';
import { UsuarioRepository } from '../../usuarios/repositories/usuario.repository.js';

interface JwtPayload {
  sub: string;
  email: string;
  roleId: string;
  roleName?: string;
  scope?: string;
}

interface CachedAuthContext {
  roleName: string;
  status: string;
  isVerified: boolean;
  expiresAt: number;
}

const AUTH_CACHE_TTL_MS = 15_000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly authCache = new Map<string, CachedAuthContext>();

  constructor(
      configService: ConfigService,
      private readonly roleRepository: RoleRepository,
      private readonly usuarioRepository: UsuarioRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: JwtPayload) {
    // Bloquear tokens temporales de desafío 2FA en endpoints protegidos
    if (payload.scope === '2FA_PENDING') {
      throw new UnauthorizedException('Debes completar la verificación de segundo factor (2FA) para acceder.');
    }

    const cacheKey = `${payload.sub}:${payload.roleId}`;
    const now = Date.now();
    const cached = this.authCache.get(cacheKey);

    let roleName = cached && cached.expiresAt > now ? cached.roleName : undefined;
    let userStatus = cached && cached.expiresAt > now ? cached.status : undefined;
    let isVerified = cached && cached.expiresAt > now ? cached.isVerified : undefined;

    if (!roleName || !userStatus || isVerified === undefined) {
      try {
        const user = await this.usuarioRepository.findById(payload.sub);
        userStatus = user.status;
        isVerified = user.isVerified;
        roleName = user.role?.name || payload.roleName;
      } catch {
        throw new UnauthorizedException('El usuario de la sesión ya no existe.');
      }

      if (!roleName) {
        const role = await this.roleRepository.findById(payload.roleId);
        if (!role) throw new UnauthorizedException('Rol inválido asignado al usuario.');
        roleName = role.name;
      }

      this.authCache.set(cacheKey, {
        roleName,
        status: userStatus,
        isVerified,
        expiresAt: now + AUTH_CACHE_TTL_MS,
      });
    }

    if (!isVerified) {
      throw new UnauthorizedException('Debes verificar tu correo electrónico para acceder.');
    }

    if (userStatus !== 'ACTIVE') {
      throw new UnauthorizedException('La cuenta del usuario no se encuentra activa.');
    }

    return { 
        id: payload.sub,
        userId: payload.sub, 
        email: payload.email, 
        roleId: payload.roleId, 
        roleName,
        role: roleName,
    };
  }
}

