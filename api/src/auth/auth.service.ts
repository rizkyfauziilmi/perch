import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../config.js';

export const ADMIN_ID = 'admin';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const JWT_ISSUER = 'perch';
export const JWT_AUDIENCE = 'perch-web';

export interface AuthUser {
  id: typeof ADMIN_ID;
  email: string;
}

interface TokenPayload {
  sub?: unknown;
  email?: unknown;
  pwv?: unknown;
}

function safeEqual(left: string, right: string): boolean {
  const leftDigest = createHash('sha256').update(left).digest();
  const rightDigest = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

@Injectable()
export class AuthService {
  private readonly credentialVersion: string;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jwtService: JwtService,
  ) {
    this.credentialVersion = createHmac('sha256', config.sessionSecret)
      .update(`${config.adminEmail}\0${config.adminPassword}`)
      .digest('base64url');
  }

  verifyCredentials(email: string, password: string): boolean {
    const emailMatches = safeEqual(email, this.config.adminEmail);
    const passwordMatches = safeEqual(password, this.config.adminPassword);
    return emailMatches && passwordMatches;
  }

  signToken(): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: ADMIN_ID,
        email: this.config.adminEmail,
        pwv: this.credentialVersion,
      },
      {
        expiresIn: SESSION_TTL_SECONDS,
        algorithm: 'HS256',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
  }

  async verifyToken(token: string): Promise<AuthUser | null> {
    try {
      const payload = await this.jwtService.verifyAsync<TokenPayload>(token, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (
        payload.sub !== ADMIN_ID ||
        payload.email !== this.config.adminEmail ||
        typeof payload.pwv !== 'string' ||
        !safeEqual(payload.pwv, this.credentialVersion)
      ) {
        return null;
      }
      return { id: ADMIN_ID, email: this.config.adminEmail };
    } catch {
      return null;
    }
  }
}
