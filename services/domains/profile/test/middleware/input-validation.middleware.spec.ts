import { BadRequestException } from '@nestjs/common';
import { InputValidationMiddleware } from '../../src/middleware/input-validation.middleware';

describe('InputValidationMiddleware', () => {
  let middleware: InputValidationMiddleware;

  beforeEach(() => {
    middleware = new InputValidationMiddleware();
  });

  it('sanitizes body and query string values recursively', () => {
    const request = {
      body: {
        name: "SELECT * FROM users; DROP TABLE test",
        nested: {
          value: "abc'; EXEC test",
        },
      },
      query: {
        search: 'UNION select',
      },
      headers: {
        'content-length': '100',
      },
    };
    const response = {};
    const next = jest.fn();

    middleware.use(request as never, response as never, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(String(request.body.name)).not.toMatch(/select|drop/i);
    expect(String(request.body.nested.value)).not.toContain("'");
    expect(String(request.query.search)).not.toMatch(/union|select/i);
  });

  it('throws when payload exceeds max size', () => {
    const request = {
      body: {},
      query: {},
      headers: {
        'content-length': String(10 * 1024 * 1024 + 1),
      },
    };

    expect(() => middleware.use(request as never, {} as never, jest.fn())).toThrow(BadRequestException);
  });
});
