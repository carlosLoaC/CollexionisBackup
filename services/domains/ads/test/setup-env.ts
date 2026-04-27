if (!process.env['NODE_ENV']) (process.env as Record<string, string>)['NODE_ENV'] = 'test';
process.env.SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || 'x'.repeat(32);
process.env.SERVICE_TOKEN_INTERNAL = process.env.SERVICE_TOKEN_INTERNAL || 'y'.repeat(32);
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS || 'http://localhost:4000';
process.env.SERVICE_IP = process.env.SERVICE_IP || 'http://localhost:3014';
