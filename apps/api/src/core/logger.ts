import crypto from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import pino, { type Logger } from 'pino';
import type { Env } from '../env.js';
import type { AppEnv } from '../types.js';
import { loggablePath } from './loggable-path.js';

export function createLogger(level: Env['LOG_LEVEL']): Logger {
  return pino({
    level,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'body',
        'token',
        'password',
        'guestCode',
        'choices',
        'submission',
        '*.token',
        '*.choices',
        '*.submission',
      ],
      remove: true,
    },
  });
}

/**
 * Structured request logger. NEVER reads or logs request bodies or cookies.
 */
export function requestLoggerMiddleware(logger: Logger): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const reqId = crypto.randomUUID();
    const start = performance.now();
    c.set('reqId', reqId);
    c.header('X-Request-Id', reqId);

    await next();

    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    const status = c.res.status;
    const payload = {
      reqId,
      method: c.req.method,
      path: loggablePath(c.req.path),
      status,
      durationMs,
    };

    if (status >= 500) {
      logger.error(payload, 'HTTP request failed');
    } else if (status >= 400) {
      logger.warn(payload, 'HTTP client error');
    } else {
      logger.info(payload, 'HTTP request completed');
    }
  };
}
