import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Inject,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieSerializeOptions } from '@nestjs/common';
import {
  loginSchema,
  type LoginInput,
  type SessionUser,
} from '@perch/shared';
import type { Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config.js';
import {
  AuthService,
  SESSION_TTL_SECONDS,
  type AuthUser,
} from './auth.service.js';
import { SESSION_COOKIE_NAME } from './cookies.js';
import { CurrentUser } from './current-user.decorator.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly adapterHost: HttpAdapterHost,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionUser> {
    if (!this.authService.verifyCredentials(body.email, body.password)) {
      this.logger.warn('Failed login attempt');
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = await this.authService.signToken();
    this.adapterHost.httpAdapter.setCookie(res, SESSION_COOKIE_NAME, token, {
      ...this.cookieOptions(),
      maxAge: SESSION_TTL_SECONDS,
    });
    this.logger.log('Admin logged in');
    return { email: this.config.adminEmail };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    this.adapterHost.httpAdapter.clearCookie(
      res,
      SESSION_COOKIE_NAME,
      this.cookieOptions(),
    );
    this.logger.log('Admin logged out');
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): SessionUser {
    return { email: user.email };
  }

  private cookieOptions(): CookieSerializeOptions {
    return {
      httpOnly: true,
      secure: this.config.secureCookie,
      sameSite: 'lax',
      path: '/',
    };
  }
}
