import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Consumer, Kafka } from 'kafkajs';
import { DomainEvent, KAFKA_CONSUMER_GROUPS, KAFKA_TOPICS } from '@app/common-dto';
import { AutoDocumentsService } from './auto-documents.service';

/**
 * 10/12/2026: consumer cua accounting-service - doc su kien CRM, kho, nhan su de sinh chung tu tu dong. Mau theo
 * user-directory.consumer cua crm-service: tu khoi dong lai khi loi (vd topic chua ton tai luc Kafka moi tao).
 * fromBeginning: lan dau chay doc lai su kien con trong Kafka de co du khach hang/hoa don nhap.
 */
@Injectable()
export class AccountingConsumer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AccountingConsumer.name);
  private consumer?: Consumer;
  private restartTimer?: ReturnType<typeof setTimeout>;
  private restartAttempt = 0;
  private destroyed = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly autoDocuments: AutoDocumentsService,
  ) {}

  onApplicationBootstrap(): void {
    void this.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    await this.consumer?.disconnect().catch(() => undefined);
  }

  private async start(): Promise<void> {
    if (this.destroyed) return;
    try {
      const kafka = new Kafka({
        clientId: 'accounting-service',
        brokers: [this.configService.get<string>('kafka.broker') ?? 'localhost:9092'],
        retry: { retries: 8 },
      });
      const consumer = kafka.consumer({ groupId: KAFKA_CONSUMER_GROUPS.ACCOUNTING_SERVICE });
      this.consumer = consumer;
      consumer.on(consumer.events.CRASH, (event) => {
        this.logger.error(`Consumer ke toan CRASH: ${event.payload.error.message}`);
        if (!event.payload.restart) this.scheduleRestart();
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [KAFKA_TOPICS.CRM, KAFKA_TOPICS.INVENTORY, KAFKA_TOPICS.HRM], fromBeginning: true });
      await consumer.run({
        eachMessage: async ({ message }) => {
          if (!message.value) return;
          let event: DomainEvent;
          try {
            event = JSON.parse(message.value.toString()) as DomainEvent;
          } catch {
            this.logger.warn('Bo qua message khong phai JSON');
            return;
          }
          if (!event?.organizationId || !event.eventType || !event.payload) return;
          await this.autoDocuments.handle(event);
        },
      });
      this.restartAttempt = 0;
      this.logger.log(`Da ket noi consumer ke toan (group=${KAFKA_CONSUMER_GROUPS.ACCOUNTING_SERVICE})`);
    } catch (err) {
      this.logger.error(`Khoi dong consumer ke toan that bai: ${(err as Error).message}`);
      this.scheduleRestart();
    }
  }

  private scheduleRestart(): void {
    if (this.destroyed) return;
    this.restartAttempt += 1;
    const delayMs = Math.min(30_000, 1000 * 2 ** this.restartAttempt);
    const previous = this.consumer;
    this.consumer = undefined;
    void previous?.disconnect().catch(() => undefined);
    this.restartTimer = setTimeout(() => void this.start(), delayMs);
  }
}
