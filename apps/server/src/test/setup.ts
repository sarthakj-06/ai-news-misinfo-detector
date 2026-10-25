// Test setup: set required environment variables before importing anything
process.env['NODE_ENV'] = 'test';
process.env['DATABASE_URL'] = process.env['DATABASE_URL'] ?? 'postgresql://verity:verity@localhost:5432/verity_test';
process.env['REDIS_URL'] = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
process.env['JWT_ACCESS_SECRET'] = process.env['JWT_ACCESS_SECRET'] ?? 'test-jwt-secret-at-least-32-characters-long';
process.env['COOKIE_SECRET'] = process.env['COOKIE_SECRET'] ?? 'test-cookie-secret-at-least-32-chars-long';
process.env['AI_SERVICE_TOKEN'] = process.env['AI_SERVICE_TOKEN'] ?? 'test-ai-service-token-at-least-32-chars';
process.env['AI_SERVICE_URL'] = process.env['AI_SERVICE_URL'] ?? 'http://localhost:8001';
process.env['CORS_ORIGINS'] = 'http://localhost:5173';
