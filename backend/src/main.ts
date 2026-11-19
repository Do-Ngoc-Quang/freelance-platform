import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { mountOpenApi } from './openapi';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // Cho phép web gọi API từ trình duyệt; chỉ các origin liệt kê (phân tách bằng dấu phẩy).
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3001').split(',') });
  mountOpenApi(app);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
