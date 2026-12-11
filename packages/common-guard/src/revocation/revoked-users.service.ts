import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';

export const REVOKED_USERS_OPTIONS = 'REVOKED_USERS_OPTIONS';
/** Endpoint noi bo cua iam-service, Gateway khong dinh tuyen tien to /api/v1/internal ra ngoai. */
export const REVOKED_USERS_PATH = '/api/v1/internal/revoked-users';

const DEFAULT_REFRESH_MS = 5000;
const REQUEST_TIMEOUT_MS = 2000;

export interface RevokedUsersOptions {
  /** Goc URL cua iam-service, vd http://iam-service:3001. */
  iamUrl: string;
  internalSecret: string;
  refreshMs?: number;
}

export interface RevokedUsersResponse {
  userIds: string[];
}

/**
 * 10/12/2026: thay blacklist tren Redis. iam-service ghi tai khoan bi thu hoi (vo hieu hoa, to chuc bi khoa)
 * vao bang `revoked_users` trong cung giao dich voi thao tac goc; Gateway va cac server WebSocket giu ban sao
 * trong bo nho, lam moi moi 5 giay. Kiem tra moi request chi con la tra Set, khong goi mang.
 *
 * Danh doi: thu hoi co hieu luc cham nhat 5 giay (Redis truoc day la tuc thi). IAM tam khong tra loi thi giu
 * danh sach cu (fail-open giong Redis truoc day), khoi phuc tu dong o lan lam moi sau.
 */
@Injectable()
export class RevokedUsersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RevokedUsersService.name);
  private revoked = new Set<string>();
  private timer?: ReturnType<typeof setInterval>;
  private failing = false;

  constructor(@Inject(REVOKED_USERS_OPTIONS) private readonly options: RevokedUsersOptions) {}

  async onModuleInit(): Promise<void> {
    await this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.options.refreshMs ?? DEFAULT_REFRESH_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  isRevoked(userId: string): boolean {
    return this.revoked.has(userId);
  }

  async refresh(): Promise<void> {
    try {
      const res = await fetch(`${this.options.iamUrl}${REVOKED_USERS_PATH}`, {
        headers: { [INTERNAL_SHARED_SECRET_HEADER]: this.options.internalSecret },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as Partial<RevokedUsersResponse>;
      if (!Array.isArray(body?.userIds)) throw new Error('phan hoi khong hop le');
      this.revoked = new Set(body.userIds.filter((id): id is string => typeof id === 'string'));
      if (this.failing) this.logger.log('Da lay lai duoc danh sach tai khoan bi thu hoi tu iam-service');
      this.failing = false;
    } catch (err) {
      // Chi log lan dau cua moi dot loi, tranh ghi log moi 5 giay khi IAM dang khoi dong lai.
      if (!this.failing) {
        this.logger.warn(
          `Khong lay duoc danh sach tai khoan bi thu hoi, giu ban cu: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      this.failing = true;
    }
  }
}
