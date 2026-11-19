import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';

let app: INestApplication;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
});
afterAll(async () => { await app.get<Pool>(PG).end(); await app.close(); });

describe('vận hành', () => {
  it('/health và /ready trả 200, không cần đăng nhập', async () => {
    expect((await http().get('/health')).body).toEqual({ status: 'ok' });
    expect((await http().get('/ready')).body).toEqual({ status: 'ready' });
  });

  it('có tiêu đề bảo mật và không lộ X-Powered-By', async () => {
    const r = await http().get('/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('X-Request-Id: tự sinh, giữ mã hợp lệ, bỏ mã bẩn, có trong lỗi problem+json', async () => {
    const a = await http().get('/health');
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect((await http().get('/health').set('X-Request-Id', 'trace-12345678')).headers['x-request-id']).toBe('trace-12345678');
    expect((await http().get('/health').set('X-Request-Id', 'bad id\twith space')).headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const e = await http().get('/khong-co').set('X-Request-Id', 'trace-87654321');
    expect(e.status).toBe(404);
    expect(e.body.requestId).toBe('trace-87654321');
  });
});
