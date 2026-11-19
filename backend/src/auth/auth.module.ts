import { BadRequestException, Body, Controller, Global, Inject, Injectable, Module, Post, UnauthorizedException } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { IsEmail, IsIn, IsString, Length, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { PG } from '../db/db.module';
import { AuthGuard } from './auth';

class RegisterDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) password: string;
  @IsIn(['client', 'freelancer']) role: 'client' | 'freelancer'; // admin chỉ tạo thủ công
  @IsString() @MinLength(1) fullName: string;
  @IsString() @Length(2, 2) countryCode: string;
}
class LoginDto {
  @IsEmail() email: string;
  @IsString() password: string;
}

@Injectable()
export class AuthService {
  constructor(@Inject(PG) private db: Pool, private jwt: JwtService) {}

  private token(u: { id: string; role: string }) {
    return this.jwt.signAsync({ sub: u.id, role: u.role });
  }

  async register(d: RegisterDto) {
    const hash = await bcrypt.hash(d.password, 10);
    try {
      const { rows } = await this.db.query(
        `INSERT INTO users(email,password_hash,role,full_name,country_code)
         VALUES($1,$2,$3,$4,upper($5)) RETURNING id, role`,
        [d.email, hash, d.role, d.fullName, d.countryCode]);
      if (d.role === 'freelancer') {
        await this.db.query(`INSERT INTO freelancer_profiles(user_id, headline) VALUES($1,'')`, [rows[0].id]);
      }
      return { token: await this.token(rows[0]) };
    } catch (e: any) {
      if (e.code === '23505') throw new BadRequestException('Email đã tồn tại');
      throw e;
    }
  }

  async login(d: LoginDto) {
    const { rows } = await this.db.query(
      `SELECT id, role, password_hash FROM users WHERE email=$1 AND is_active`, [d.email]);
    const u = rows[0];
    if (!u?.password_hash || !(await bcrypt.compare(d.password, u.password_hash)))
      throw new UnauthorizedException('Sai email hoặc mật khẩu');
    return { token: await this.token(u) };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private s: AuthService) {}
  @Post('register') register(@Body() d: RegisterDto) { return this.s.register(d); }
  @Post('login') login(@Body() d: LoginDto) { return this.s.login(d); }
}

@Global()
@Module({
  imports: [JwtModule.register({
    global: true,
    secret: process.env.JWT_SECRET ?? (() => { throw new Error('JWT_SECRET chưa được đặt'); })(),
    signOptions: { expiresIn: '7d' },
  })],
  providers: [AuthService, AuthGuard],
  controllers: [AuthController],
  exports: [AuthGuard],
})
export class AuthModule {}
