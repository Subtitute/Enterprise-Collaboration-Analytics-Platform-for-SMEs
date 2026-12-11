import { DEV_FALLBACK_INTERNAL_SHARED_SECRET } from '@app/common-dto';

export default () => ({
  port: parseInt(process.env.PORT ?? '3003', 10),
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
  minio: {
    // Dung de PUT/REMOVE object server-to-server, ben trong Docker network (vd "minio").
    endpoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    port: parseInt(process.env.MINIO_PORT ?? '9000', 10),
    useSsl: (process.env.MINIO_USE_SSL ?? 'false') === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY,
    bucket: process.env.MINIO_BUCKET,
    // Dung rieng de KY presigned GET URL - phai la host:port ma TRINH DUYET cua client
    // phan giai duoc (vd "localhost:9010" qua port mapping cua docker-compose), khac voi
    // hostname noi bo "minio" o tren. Neu khong cau hinh, fallback ve endpoint/port noi bo
    // (dung cho truong hop chay MinIO truc tiep tren localhost, khong qua Docker).
    publicEndpoint: process.env.MINIO_PUBLIC_ENDPOINT ?? process.env.MINIO_ENDPOINT ?? 'localhost',
    publicPort: parseInt(process.env.MINIO_PUBLIC_PORT ?? process.env.MINIO_PORT ?? '9000', 10),
    publicUseSsl: (process.env.MINIO_PUBLIC_USE_SSL ?? process.env.MINIO_USE_SSL ?? 'false') === 'true',
  },
  // 11/12/2026: RAG tai lieu cho Chat bot noi bo (Technical_Spec.md muc 23) - nhung van ban bang model
  // cuc bo multilingual-e5-small trong ml-service (thay Gemini embedding API). Mac dinh la hostname noi
  // bo cua docker-compose; ML_SERVICE_URL rong = tat RAG (search tra rong kem `ragEnabled: false`).
  ml: {
    url: process.env.ML_SERVICE_URL ?? 'http://ml-service:8000',
  },
  // 26/10/2026: tai lieu theo pham vi du an - backfill read-model thanh vien du an tu Project-Task
  // Service luc khoi dong (project-scope/project-scope-sync.service.ts). Mac dinh la hostname noi bo
  // cua docker-compose (cung internal-net); chay local ngoai Docker thi dat PROJECT_TASK_SERVICE_URL.
  // Bi mat noi bo: cung bien INTERNAL_SHARED_SECRET voi InternalAuthGuard (fallback dev giong guard).
  projectTask: {
    url: process.env.PROJECT_TASK_SERVICE_URL ?? 'http://project-task-service:3002',
  },
  internalSecret: process.env.INTERNAL_SHARED_SECRET || DEV_FALLBACK_INTERNAL_SHARED_SECRET,
});
