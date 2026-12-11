import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { DeadLetterEnvelope, PaginatedResponse, paginate } from '@app/common-dto';
import { FailedEvent } from './failed-event.entity';
import { ListFailedEventsQueryDto } from './dto/list-failed-events-query.dto';

/**
 * 28/07/2026: service cho man hinh quan tri "Danh sach su kien loi" (Technical_Spec.md muc 14 -
 * nang cap Dead Letter Queue). MAU THAM CHIEU: notifications/notifications.service.ts (cung
 * quy uoc phan trang paginate() cua @app/common-dto).
 * 10/12/2026: chuyen tu Mongoose sang TypeORM/PostgreSQL.
 */
@Injectable()
export class FailedEventsService {
  private readonly logger = new Logger(FailedEventsService.name);

  constructor(
    @InjectRepository(FailedEvent) private readonly repo: Repository<FailedEvent>,
  ) {}

  /**
   * Ghi 1 DeadLetterEnvelope (nhan tu KAFKA_TOPICS.DLQ) vao bang failed_events. KHONG can co che chong trung
   * phuc tap (vd unique index theo eventId nhu Notification.eventId) - day la du lieu CHAN DOAN
   * loi (diagnostic), khong phai du lieu nghiep vu; 1 vai ban ghi trung do Kafka redeliver hiem
   * gap (vd FailedEventsConsumerService restart giua chung, truoc khi kafkajs commit offset) la
   * danh doi chap nhan duoc, khong dang de them do phuc tap idempotency o day.
   */
  async record(envelope: DeadLetterEnvelope): Promise<void> {
    await this.repo.save(this.repo.create({ ...envelope, failedAt: new Date(envelope.failedAt) }));
    this.logger.debug(
      `Da luu 1 failed event (errorType=${envelope.errorType}, sourceTopic=${envelope.sourceTopic}, eventId=${envelope.eventId ?? 'null'})`,
    );
  }

  /**
   * Danh sach loi cua 1 to chuc, phan trang, moi nhat truoc - dung cho GET /failed-events.
   *
   * 28/07/2026 (fix qua "ultimate check" toan he thong): bao gom CA cac ban ghi organizationId
   * = null - day la truong hop message loi ngay TU KHAU DOC JSON (vd MALFORMED_JSON), truoc khi
   * he thong kip doc duoc organizationId tu message goc, nen KHONG THE gan cho bat ky to chuc
   * nao. Truoc day filter chi lay dung { organizationId }, khien nhom loi nghiem trong nhat (loi
   * ha tang - message khong parse duoc) VINH VIEN vo hinh voi moi Org Admin (chi xem duoc qua
   * truy van thang vao CSDL). Vi he thong nay khong co khai niem "System Admin" toan nen tang
   * (moi Org Admin chi thuoc 1 to chuc), danh doi duoc chap nhan: cho MOI Org Admin thay duoc cac
   * ban ghi khong xac dinh duoc to chuc (FE gan nhan "Khong xac dinh to chuc") - day la du lieu
   * CHAN DOAN ha tang dung luong thap (khong phai du lieu nghiep vu cua rieng to chuc nao), nen
   * khong vi pham ranh gioi cach ly du lieu giua cac to chuc (tenant isolation) theo nghia thuc chat.
   */
  async findForOrganization(
    organizationId: string,
    query: ListFailedEventsQueryDto,
  ): Promise<PaginatedResponse<FailedEvent>> {
    const [data, total] = await this.repo.findAndCount({
      where: [{ organizationId }, { organizationId: IsNull() }],
      order: { failedAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    return paginate(data, total, query.page, query.limit);
  }
}
