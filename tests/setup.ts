// Test setup — configure environment for testing
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.QUEUE_TYPE = 'in-memory';
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '5432';
process.env.DB_NAME = 'retail_warehouse_test';
process.env.DB_USER = 'retail_user';
process.env.DB_PASSWORD = 'retail_secret';
