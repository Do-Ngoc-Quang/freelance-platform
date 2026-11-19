import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { mountOpenApi } from './openapi';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // Cho phép web gọi API từ trình duyệt; chỉ các origin liệt kê (phân tách bằng dấu phẩy).
  // Production bắt buộc khai báo CORS_ORIGIN, không dùng mặc định localhost.
  if (process.env.NODE_ENV === 'production' && !process.env.CORS_ORIGIN) throw new Error('Thiếu CORS_ORIGIN ở production');
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3001').split(','), methods: ['GET', 'POST', 'PUT', 'DELETE'], maxAge: 600 });
  app.useBodyParser('json', { limit: '100kb' });
  mountOpenApi(app);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
