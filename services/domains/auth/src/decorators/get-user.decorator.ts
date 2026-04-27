/**
 * GET USER DECORATOR
 * Extrae propiedades del usuario desde el JWT
 */

import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const getUserFromContext = (data: string | undefined, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  const user = request.user;

  if (!user) {
    return undefined;
  }

  return data ? user[data] : user;
};

export const GetUser = createParamDecorator(
  getUserFromContext,
);
