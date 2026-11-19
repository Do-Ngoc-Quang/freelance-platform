import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';

import { isDefaultEnglish, translateValidation } from './problem-vi';

const TITLES: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ', 401: 'Chưa xác thực', 403: 'Không có quyền', 404: 'Không tìm thấy',
  409: 'Xung đột trạng thái', 429: 'Quá nhiều yêu cầu', 413: 'Dữ liệu gửi lên quá lớn', 500: 'Lỗi máy chủ', 503: 'Dịch vụ chưa sẵn sàng',
};

/** Lỗi chuẩn RFC 9457: `application/problem+json`. Lỗi 5xx không lộ chi tiết nội bộ. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private log = new Logger('http');
  catch(e: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const res = http.getResponse();
    const req = http.getRequest();
    const status = e instanceof HttpException ? e.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    if (status >= 500) this.log.error(`[${req?.id ?? '-'}] ${e instanceof Error ? e.stack : String(e)}`);
    let detail: string | undefined;
    let errors: string[] | undefined;
    if (e instanceof HttpException && status < 500) {
      const r: any = e.getResponse();
      const m = typeof r === 'string' ? r : r?.message;
      if (Array.isArray(m)) { errors = m.map((x) => translateValidation(String(x))); detail = 'Một hoặc nhiều trường không hợp lệ'; }
      else if (typeof m === 'string' && m !== e.name && !isDefaultEnglish(m)) detail = translateValidation(m);
    }
    res.status(status).type('application/problem+json').send({
      type: 'about:blank',
      title: TITLES[status] ?? 'Lỗi',
      status,
      ...(detail ? { detail } : {}),
      ...(errors ? { errors } : {}),
      instance: req?.url,
      ...(req?.id ? { requestId: req.id } : {}),
    });
  }
}
