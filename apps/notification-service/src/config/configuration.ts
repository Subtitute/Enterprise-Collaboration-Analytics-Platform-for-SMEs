// 10/12/2026: MongoDB -> PostgreSQL; bo Redis. Cung bo bien DB_* nhu cac service khac (khong ghep chuoi
// ket noi san nen mat khau co ky tu dac biet van dung).
export default () => ({
  port: parseInt(process.env.PORT ?? '3004', 10),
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
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
  },
});
