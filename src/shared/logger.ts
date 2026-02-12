import pino from 'pino';
import { config } from '../config';

const isProduction = config.env === 'production';

export const logger = pino({
  level: config.logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level(label) {
      return { level: label };
    },
    bindings(bindings) {
      return {
        pid: bindings.pid,
        hostname: bindings.hostname,
        service: bindings.name,
      };
    },
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:MM:ss.l',
            ignore: 'pid,hostname',
          },
        },
      }),
});

/**
 * Creates a child logger scoped to a specific service/module.
 */
export function createServiceLogger(serviceName: string) {
  return logger.child({ service: serviceName });
}

export type Logger = pino.Logger;
