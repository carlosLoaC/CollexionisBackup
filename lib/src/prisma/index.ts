// Paths to the shared Prisma schema/config so every microservice uses the same source of truth
import path from 'path';

export const sharedPrismaSchema = path.join(__dirname, 'shared.prisma');
export const sharedPrismaConfig = path.join(__dirname, 'prisma.config.ts');
