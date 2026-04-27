import {
  Injectable,
  NestMiddleware,
  BadRequestException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class InputValidationMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // Sanitize string inputs
    if (req.body) {
      this.sanitizeObject(req.body);
    }

    if (req.query) {
      this.sanitizeObject(req.query);
    }

    // Validate content length
    const contentLength = parseInt(req.headers['content-length'] || '0');
    if (contentLength > 10 * 1024 * 1024) { // 10MB limit
      throw new BadRequestException('Payload too large');
    }

    next();
  }

  private sanitizeObject(obj: Record<string, unknown>): void {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = obj[key];

        if (typeof value === 'string') {
          // Remove SQL injection attempts
          obj[key] = this.sanitizeString(value);
        } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          this.sanitizeObject(value as Record<string, unknown>);
        }
      }
    }
  }

  private sanitizeString(value: string): string {
    // Remove common SQL injection patterns
    const sqlInjectionPatterns = [
      /(\b(UNION|SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE|SCRIPT)\b)/gi,
      /['";\\]/g,
    ];

    let sanitized = value;
    sqlInjectionPatterns.forEach((pattern) => {
      sanitized = sanitized.replace(pattern, '');
    });

    return sanitized;
  }
}
