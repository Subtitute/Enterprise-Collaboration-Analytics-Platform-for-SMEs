import { Injectable } from '@nestjs/common';

const MAX_ENTRIES = 1000;

/**
 * 10/12/2026: cache ket qua truy van trong bo nho (thay Redis). Chi dung cho GET /analytics/summary
 * (Dashboard polling, TTL vai giay) va Nhan xet AI (TTL 30 phut, tranh goi lai Gemini). analytics-service
 * chay 1 instance nen cache cuc bo la du; khoi dong lai thi mat cache, lan goi sau truy van lai TimescaleDB.
 *
 * Giu API bat dong bo nhu RedisService cu de noi goi khong doi. Luu ban JSON de moi lan doc la 1 ban sao
 * doc lap (noi goi sua ket qua khong lam hong cache).
 */
@Injectable()
export class CacheService {
  private readonly entries = new Map<string, { json: string; expiresAt: number }>();

  async getJson<T>(key: string): Promise<T | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return JSON.parse(entry.json) as T;
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    this.entries.delete(key);
    if (this.entries.size >= MAX_ENTRIES) this.evict();
    this.entries.set(key, { json: JSON.stringify(value), expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  /** Xoa muc het han; van day thi bo muc ghi som nhat (Map giu thu tu chen). */
  private evict(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
    if (this.entries.size >= MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }
}
