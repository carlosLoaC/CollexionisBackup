import { defineConfig } from '@prisma/config';
import path from 'path';

// Prisma 7 config centralizado para todos los microservicios
// Usa shared.prisma como schema unico y toma DATABASE_URL desde env
export default defineConfig({
  schema: path.join(__dirname, 'shared.prisma'),
  datasource: {
    url: process.env.DATABASE_URL || process.env.DATABASE_URL_SESSION,
  },
});
