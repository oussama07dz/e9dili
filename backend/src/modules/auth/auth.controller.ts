import { Controller, Post, Body, Get, Patch, UseGuards, Res, HttpCode } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterProDto } from './dto/register-pro.dto';
import { LoginDto } from './dto/login.dto';
import {
  GoogleAuthDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdateProfileDto,
  ChangePasswordDto,
  VerifyEmailDto,
  ResendVerificationDto,
} from './dto/auth-extra.dto';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { isProductionRuntime } from '../../common/utils/env.util';

const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res: Response, token: string): void {
  res.cookie('eqdili_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionRuntime(),
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  });
}

function clearAuthCookie(res: Response): void {
  res.clearCookie('eqdili_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionRuntime(),
    path: '/',
  });
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new customer account' })
  @ApiResponse({ status: 201, description: 'Customer successfully registered with JWT' })
  @ApiResponse({ status: 409, description: 'Email or phone number already exists' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('register/pro')
  @ApiOperation({ summary: 'Atomically register a new artisan (User + ProProfile + welcome bonus)' })
  @ApiResponse({ status: 201, description: 'Artisan successfully registered with JWT' })
  @ApiResponse({ status: 409, description: 'Email or phone number already exists' })
  async registerPro(
    @Body() dto: RegisterProDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerPro(dto);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Login with Email or Phone Number + Password' })
  @ApiResponse({ status: 200, description: 'Login successful with JWT access token' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Clear HttpOnly authentication cookie' })
  async logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookie(res);
    return { success: true };
  }

  @Post('google')
  @HttpCode(200)
  @ApiOperation({ summary: '1-Click Google OAuth login/registration with Google Identity Services' })
  @ApiResponse({ status: 200, description: 'Google authentication successful with JWT' })
  async googleAuth(
    @Body() dto: GoogleAuthDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.googleAuth(dto);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('forgot-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Request a 6-digit password reset OTP code via email' })
  @ApiResponse({
    status: 200,
    description:
      'Enumeration-safe response confirming a password reset code was dispatched if an account exists',
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reset password using a 6-digit OTP code (or legacy single-use reset token)',
  })
  @ApiResponse({ status: 200, description: 'Password updated successfully' })
  @ApiResponse({
    status: 400,
    description: 'Invalid, expired, or already used reset code or token',
  })
  @ApiResponse({
    status: 429,
    description: 'Too many invalid attempts (OTP locked)',
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('verify-email')
  @HttpCode(200)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify email address using a 6-digit OTP code' })
  @ApiResponse({ status: 200, description: 'Email verified successfully' })
  @ApiResponse({ status: 400, description: 'Invalid, expired, or already used code' })
  @ApiResponse({ status: 429, description: 'Too many invalid attempts (OTP locked)' })
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @CurrentUser() currentUser: any,
  ) {
    return this.authService.verifyEmail(dto, currentUser);
  }

  @Post('resend-verification')
  @HttpCode(200)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resend email verification OTP code' })
  @ApiResponse({ status: 200, description: 'Verification code dispatched (enumeration-safe when unauthenticated)' })
  @ApiResponse({ status: 429, description: 'Resend cooldown or rate limit active (authenticated)' })
  async resendVerification(
    @Body() dto: ResendVerificationDto,
    @CurrentUser() currentUser: any,
  ) {
    return this.authService.resendVerification(dto, currentUser);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Current user profile' })
  async getProfile(@CurrentUser() user: any) {
    const emailVerifiedAt = user.emailVerifiedAt ?? null;
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      emailVerified: Boolean(emailVerifiedAt),
      emailVerifiedAt,
      phoneNumber: user.phoneNumber,
      role: user.role,
      languagePref: user.languagePref,
      avatarUrl: user.avatarUrl,
      proProfile: user.proProfile,
    };
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update authenticated user profile information' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @ApiResponse({ status: 409, description: 'Phone number already in use' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(userId, dto);
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password for authenticated user' })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @ApiResponse({ status: 400, description: 'Current password invalid' })
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(userId, dto);
  }
}
