import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { l2Normalize } from './utils/vector.util';

// 11/12/2026: nhung van ban bang model CUC BO multilingual-e5-small chay trong ml-service (thay Gemini
// embedding API - khong con phu thuoc khoa/han ngach nha cung cap). Goi POST /api/v1/internal/embeddings
// voi x-internal-secret: ngoai le duy nhat cua quy uoc "chi giao tiep qua Kafka" vi cau hoi tim kiem can
// vector NGAY (Technical_Spec.md muc 23) - cung kieu voi backfill du an (project-scope-sync.service.ts).
const MODEL_PATH = '/api/v1/internal/embeddings/model';
const EMBED_PATH = '/api/v1/internal/embeddings';
// Cau hoi nam tren duong dong bo cua Chat bot (moi tool call 10s) - timeout rieng ngan hon.
const QUERY_TIMEOUT_MS = 8_000;
const DOCUMENT_TIMEOUT_MS = 60_000;
// Khop lo suy luan cua ml-service (app/embedding.py) - ml-service nhan toi da 32 doan/lan.
const EMBEDDING_BATCH_SIZE = 16;
// Ma model doi chi khi ml-service duoc build lai - nho 5 phut la du, moi lan nhung cung cap nhat lai.
const MODEL_CACHE_MS = 5 * 60_000;

/**
 * 11/12/2026: loi khi goi ml-service. `serviceLevel` = loi cua CA dich vu (ml-service tat/khoi dong lai,
 * thieu model 503, sai bi mat noi bo, mat mang/timeout) - moi file deu se that bai nhu nhau, nen
 * DocumentIndexerService tam dung CA vong index thay vi lan luot thu tung file.
 */
export class EmbeddingError extends Error {
  constructor(
    message: string,
    readonly serviceLevel: boolean,
  ) {
    super(message);
    this.name = 'EmbeddingError';
  }
}

export interface EmbeddingResult {
  model: string;
  vectors: number[][];
}

@Injectable()
export class EmbeddingService {
  private cachedModel: { id: string; at: number } | null = null;

  constructor(private readonly configService: ConfigService) {}

  isEnabled(): boolean {
    return !!this.configService.get<string>('ml.url');
  }

  /** Ma model ml-service dang dung - file da index bang model khac se duoc index lai. */
  async currentModel(): Promise<string> {
    if (this.cachedModel && Date.now() - this.cachedModel.at < MODEL_CACHE_MS) return this.cachedModel.id;
    const body = await this.request<{ model?: string }>(MODEL_PATH, { method: 'GET' }, QUERY_TIMEOUT_MS);
    if (!body.model) throw new EmbeddingError('ml-service tra ve ma model rong', true);
    this.cachedModel = { id: body.model, at: Date.now() };
    return body.model;
  }

  async embedQuery(text: string): Promise<number[]> {
    const { vectors } = await this.embedBatch([text], 'query', QUERY_TIMEOUT_MS);
    return vectors[0];
  }

  async embedDocuments(texts: string[]): Promise<EmbeddingResult> {
    const result: EmbeddingResult = { model: '', vectors: [] };
    for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = await this.embedBatch(texts.slice(i, i + EMBEDDING_BATCH_SIZE), 'passage', DOCUMENT_TIMEOUT_MS);
      // ml-service doi model giua chung (vua build lai) -> vector 2 model khong so sanh duoc voi nhau.
      if (result.model && batch.model !== result.model) throw new EmbeddingError('Model embedding doi trong luc index', true);
      result.model = batch.model;
      result.vectors.push(...batch.vectors);
    }
    return result;
  }

  private async embedBatch(texts: string[], kind: 'query' | 'passage', timeoutMs: number): Promise<EmbeddingResult> {
    const body = await this.request<{ model?: string; dimensions?: number; vectors?: number[][] }>(
      EMBED_PATH,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texts, kind }) },
      timeoutMs,
    );
    const vectors = body.vectors ?? [];
    if (!body.model || vectors.length !== texts.length || vectors.some((v) => v.length !== body.dimensions)) {
      throw new Error(`ml-service tra ve ${vectors.length}/${texts.length} vector khong hop le`);
    }
    this.cachedModel = { id: body.model, at: Date.now() };
    return { model: body.model, vectors: vectors.map(l2Normalize) };
  }

  private async request<T>(path: string, init: RequestInit, timeoutMs: number): Promise<T> {
    const baseUrl = this.configService.get<string>('ml.url');
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), [INTERNAL_SHARED_SECRET_HEADER]: this.configService.get<string>('internalSecret') ?? '' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new EmbeddingError(`Khong goi duoc ml-service (mang/timeout): ${(err as Error).message}`, true);
    }
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      // 4xx khac 401 = du lieu cua chinh lan goi nay sai (vd doan qua dai) - chi file nay that bai.
      throw new EmbeddingError(`ml-service embedding tra ve HTTP ${res.status}: ${text}`, res.status === 401 || res.status >= 500);
    }
    return (await res.json()) as T;
  }
}
