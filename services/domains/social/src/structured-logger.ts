import { Logger } from '@nestjs/common';

export interface StructuredLogEntry {
  correlationId?: string;
  action: string;
  actorId?: string;
  resource?: string;
  resourceId?: string;
  status: 'initiated' | 'completed' | 'error';
  details?: Record<string, any>;
  timestamp: string;
  error?: string;
}

export class StructuredLogger {
  private logger = new Logger();

  log(entry: StructuredLogEntry): void {
    this.logger.log(JSON.stringify(entry));
  }

  error(entry: StructuredLogEntry & { error: string }): void {
    this.logger.error(JSON.stringify(entry));
  }

  debug(entry: StructuredLogEntry): void {
    this.logger.debug(JSON.stringify(entry));
  }
}

export function createLogEntry(
  action: string,
  status: 'initiated' | 'completed' | 'error',
  actorId?: string,
  overrides?: Partial<StructuredLogEntry>,
): StructuredLogEntry {
  return {
    action,
    status,
    actorId,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}
