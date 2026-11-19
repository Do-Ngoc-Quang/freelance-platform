import { BadRequestException, Controller, ForbiddenException, Get, Global, Inject, Injectable, Module, NotFoundException, Param, Post, Query, Req, Res, UseGuards, PayloadTooLargeException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from '../auth';

export const MAX_FILE_BYTES = () => Number(process.env.FILE_MAX_BYTES ?? 5 * 1024 * 1024);
const MAX_FILES_PER_USER = 50;

/** Loại tệp cho phép và chữ ký (magic bytes) tương ứng; không tin Content-Type do client khai. */
const TYPES: Record<string, { ext: string; magic: number[] }> = {
  'image/png': { ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  'image/jpeg': { ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
  'application/pdf': { ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
};
export const ALLOWED_TYPES = Object.keys(TYPES);

/** Cổng lưu trữ: bản giả lập lưu trong CSDL; thay bằng object storage thật mà không đổi nơi gọi. */
export interface FileStorage {
  put(f: { owner: string; filename: string; contentType: string; data: Buffer }): Promise<{ key: string; size: number }>;
  get(key: string): Promise<{ filename: string; contentType: string; data: Buffer; ownerId: string } | null>;
}
export const FILE_STORAGE = Symbol('FILE_STORAGE');

@Injectable()
export class DbFileStorage implements FileStorage {
  constructor(@Inject(PG) private db: Pool) {}
  async put(f: { owner: string; filename: string; contentType: string; data: Buffer }) {
    const key = randomBytes(16).toString('hex');
    await this.db.query(
      `INSERT INTO files(key,owner_id,filename,content_type,size,sha256,data) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [key, f.owner, f.filename, f.contentType, f.data.length, createHash('sha256').update(f.data).digest('hex'), f.data]);
    return { key, size: f.data.length };
  }
  async get(key: string) {
    const r = await this.db.query('SELECT filename, content_type, data, owner_id FROM files WHERE key=$1', [key]);
    const x = r.rows[0];
    return x ? { filename: x.filename, contentType: x.content_type, data: x.data as Buffer, ownerId: x.owner_id } : null;
  }
}

/** Tên tệp an toàn: bỏ đường dẫn và ký tự điều khiển, giới hạn độ dài. */
export function safeName(raw: string | undefined, ext: string) {
  const base = (raw ?? '').split(/[\\/]/).pop()!.replace(/[^\p{L}\p{N}._ -]/gu, '').trim().slice(0, 100);
  return base || `tep.${ext}`;
}

@Injectable()
export class FilesService {
  constructor(@Inject(PG) private db: Pool, @Inject(FILE_STORAGE) private storage: FileStorage) {}

  async upload(userId: string, contentType: string, name: string | undefined, data: Buffer) {
    const t = TYPES[contentType];
    if (!t) throw new BadRequestException(`Chỉ nhận ${ALLOWED_TYPES.join(', ')}`);
    if (!data.length) throw new BadRequestException('Tệp rỗng');
    if (!t.magic.every((b, i) => data[i] === b)) throw new BadRequestException('Nội dung tệp không khớp với loại khai báo');
    const n = await this.db.query('SELECT count(*)::int AS n FROM files WHERE owner_id=$1', [userId]);
    if (n.rows[0].n >= MAX_FILES_PER_USER) throw new BadRequestException(`Tối đa ${MAX_FILES_PER_USER} tệp mỗi tài khoản`);
    const filename = safeName(name, t.ext);
    const r = await this.storage.put({ owner: userId, filename, contentType, data });
    return { key: r.key, filename, contentType, size: r.size };
  }

  /** Dùng khi gắn tệp vào portfolio/bài nộp: chỉ được gắn tệp của chính mình. */
  async assertOwned(userId: string, key: string) {
    const r = await this.db.query('SELECT 1 FROM files WHERE key=$1 AND owner_id=$2', [key, userId]);
    if (!r.rowCount) throw new BadRequestException('Tệp đính kèm không tồn tại hoặc không phải của bạn');
  }

  /** Chủ tệp, admin, mọi người nếu là tệp portfolio (công khai), hoặc hai bên hợp đồng nếu là bài nộp milestone. */
  private async canRead(u: AuthUser, key: string, ownerId: string) {
    if (u.id === ownerId || u.role === 'admin') return true;
    const r = await this.db.query(
      `SELECT EXISTS (SELECT 1 FROM portfolio_items WHERE file_key=$1)
           OR EXISTS (SELECT 1 FROM milestones m JOIN contracts c ON c.id=m.contract_id
                      WHERE m.submission_file_key=$1 AND (c.client_id=$2 OR c.freelancer_id=$2)) AS ok`, [key, u.id]);
    return r.rows[0].ok as boolean;
  }

  async read(u: AuthUser, key: string) {
    const f = await this.storage.get(key);
    // không phân biệt "không có" và "không được xem" để không lộ sự tồn tại của tệp
    if (!f || !(await this.canRead(u, key, f.ownerId))) throw new NotFoundException();
    return f;
  }
}

@Controller('files')
@UseGuards(AuthGuard)
export class FilesController {
  constructor(private s: FilesService) {}

  /** Tải lên dạng thân thô (raw): `POST /files?name=ten.pdf` với Content-Type là loại tệp. */
  @Post() async upload(@CurrentUser() u: AuthUser, @Req() req: any, @Query('name') name?: string) {
    const ct = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (!TYPES[ct]) throw new BadRequestException(`Chỉ nhận ${ALLOWED_TYPES.join(', ')}`);
    const max = MAX_FILE_BYTES();
    if (Number(req.headers['content-length'] ?? 0) > max) throw new PayloadTooLargeException(`Tệp tối đa ${Math.floor(max / 1024 / 1024)} MB`);
    const chunks: Buffer[] = []; let size = 0;
    for await (const ch of req as AsyncIterable<Buffer>) {
      size += ch.length;
      if (size > max) throw new PayloadTooLargeException(`Tệp tối đa ${Math.floor(max / 1024 / 1024)} MB`);
      chunks.push(ch);
    }
    return this.s.upload(u.id, ct, name, Buffer.concat(chunks));
  }

  @Get(':key') async download(@CurrentUser() u: AuthUser, @Param('key') key: string, @Res() res: any) {
    if (!/^[0-9a-f]{32}$/.test(key)) throw new NotFoundException();
    const f = await this.s.read(u, key);
    res.setHeader('Content-Type', f.contentType);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.filename)}`);
    res.setHeader('Cache-Control', 'private, max-age=0');
    res.send(f.data);
  }
}

@Global()
@Module({
  providers: [FilesService, { provide: FILE_STORAGE, useClass: DbFileStorage }],
  controllers: [FilesController],
  exports: [FilesService],
})
export class FilesModule {}
