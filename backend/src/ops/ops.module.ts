import { Controller, Get, Inject, MiddlewareConsumer, Module, NestMiddleware, NestModule, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { PG } from '../db';

/** Gắn mã yêu cầu (X-Request-Id) và tiêu đề bảo mật HTTP cho mọi phản hồi. */
export class RequestContextMiddleware implements NestMiddleware {
  use(req: any, res: any, next: () => void) {
    const incoming = String(req.headers['x-request-id'] ?? '');
    // chỉ nhận mã do client gửi nếu hợp lệ (tránh chèn log/header)
    req.id = /^[A-Za-z0-9._-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', req.id);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    res.removeHeader('X-Powered-By');
    const t0 = Date.now();
    res.on('finish', () => {
      // log có cấu trúc, một dòng JSON mỗi yêu cầu; không ghi query string để tránh lộ dữ liệu
      if (process.env.NODE_ENV === 'test') return;
      console.log(JSON.stringify({ t: new Date().toISOString(), id: req.id, method: req.method, path: String(req.originalUrl ?? req.url).split('?')[0], status: res.statusCode, ms: Date.now() - t0 }));
    });
    next();
  }
}

@Controller()
export class HealthController {
  constructor(@Inject(PG) private db: Pool) {}
  /** Sống: tiến trình còn chạy. */
  @Get('health') health() { return { status: 'ok' }; }
  /** Sẵn sàng: kết nối được Postgres. */
  @Get('ready') async ready() {
    try { await this.db.query('SELECT 1'); return { status: 'ready' }; }
    catch { throw new ServiceUnavailableException('Chưa kết nối được cơ sở dữ liệu'); }
  }
}

@Module({ controllers: [HealthController] })
export class OpsModule implements NestModule {
  configure(c: MiddlewareConsumer) { c.apply(RequestContextMiddleware).forRoutes('*path'); }
}
