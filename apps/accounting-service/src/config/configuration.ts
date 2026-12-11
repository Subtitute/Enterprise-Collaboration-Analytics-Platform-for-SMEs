// 10/12/2026: cau hinh accounting-service (database rieng tren server PostgreSQL chung, Kafka de nhan su kien).
export default () => ({
  port: parseInt(process.env.PORT ?? '3011', 10),
  db: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  kafka: {
    broker: process.env.KAFKA_BROKER ?? 'localhost:9092',
  },
});
