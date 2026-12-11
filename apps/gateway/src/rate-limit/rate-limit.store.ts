import { Injectable, OnModuleDestroy } from '@nestjs/common';

const SWEEP_INTERVAL_MS = 60_000;

/**
 * 10/12/2026: bo dem rate-limit fixed-window trong bo nho (thay INCR + EXPIRE tren Redis). Gateway chay 1
 * instance nen bo dem cuc bo la du va khong con truong hop "Redis treo/mat ket noi -> fail-open". Neu sau nay
 * chay nhieu instance Gateway sau load balancer, moi instance dem rieng (nguong thuc te nhan theo so instance).
 */
@Injectable()
export class RateLimitStore implements OnModuleDestroy {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  private readonly sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);

  constructor() {
    this.sweeper.unref();
  }

  /** Tang bo dem cua `key` trong cua so `windowSeconds`, tra ve so lan trong cua so hien tai. */
  hit(key: string, windowSeconds: number, now = Date.now()): number {
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return 1;
    }
    current.count += 1;
    return current.count;
  }

  /** Xoa cua so da het han de Map khong phinh theo so IP/nguoi dung tung gap. */
  sweep(now = Date.now()): void {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
