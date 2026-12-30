import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { AuthService, type AuthUser } from './auth.service.js';
import { readCookie, SESSION_COOKIE_NAME } from './cookies.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function isApiPath(path: string): boolean {
  return path === '/api' || path.startsWith('/api/');
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!isApiPath(request.path)) {
      return true;
    }

    if (MUTATING_METHODS.has(request.method)) {
      const contentType = request.headers['content-type'] ?? '';
      const mediaType = contentType.split(';')[0]?.trim().toLowerCase();
      if (mediaType !== 'application/json') {
        throw new UnsupportedMediaTypeException(
          'Content-Type must be application/json',
        );
      }
      if (request.headers.origin !== this.config.appOrigin) {
        throw new ForbiddenException('Invalid origin');
      }
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const token = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    const user = await this.authService.verifyToken(token);
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    request.user = user;
    return true;
  }
}
