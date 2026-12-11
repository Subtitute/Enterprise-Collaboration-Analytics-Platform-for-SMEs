import { Logger } from '@nestjs/common';
import { AccountingConsumer } from './accounting.consumer';

// 11/12/2026: kiem thu consumer ke toan - loc message, chuyen su kien hop le, tu khoi dong lai khi loi.

const mockConsumer = {
  events: { CRASH: 'consumer.crash' },
  on: jest.fn(),
  connect: jest.fn(async () => undefined),
  subscribe: jest.fn(async () => undefined),
  run: jest.fn(async () => undefined),
  disconnect: jest.fn(async () => undefined),
};
jest.mock('kafkajs', () => ({ Kafka: jest.fn().mockImplementation(() => ({ consumer: () => mockConsumer })) }));

type Internals = { start(): Promise<void> };

function setup() {
  const config = { get: jest.fn(() => undefined) };
  const autoDocuments = { handle: jest.fn(async () => undefined) };
  const consumer = new AccountingConsumer(config as never, autoDocuments as never);
  return { consumer, autoDocuments, start: () => (consumer as unknown as Internals).start() };
}

beforeAll(() => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});

afterEach(() => jest.useRealTimers());

describe('AccountingConsumer', () => {
  it('chi chuyen su kien day du sang AutoDocumentsService', async () => {
    const { consumer, autoDocuments, start } = setup();
    consumer.onApplicationBootstrap();
    await start();
    expect(mockConsumer.subscribe).toHaveBeenCalledWith(expect.objectContaining({ fromBeginning: true }));
    const { eachMessage } = (mockConsumer.run.mock.calls[0] as unknown[])[0] as { eachMessage: (p: { message: { value: Buffer | null } }) => Promise<void> };
    const event = { eventId: 'e-1', eventType: 'CUSTOMER_CREATED', organizationId: 'org-1', payload: { customerId: 'c-1' } };
    await eachMessage({ message: { value: null } });
    await eachMessage({ message: { value: Buffer.from('not json') } });
    await eachMessage({ message: { value: Buffer.from(JSON.stringify({ ...event, organizationId: '' })) } });
    await eachMessage({ message: { value: Buffer.from(JSON.stringify(event)) } });
    expect(autoDocuments.handle).toHaveBeenCalledTimes(1);
    expect(autoDocuments.handle).toHaveBeenCalledWith(event);
    await consumer.onModuleDestroy();
  });

  it('ket noi that bai thi hen gio thu lai, dung han khi module huy', async () => {
    const { consumer, start } = setup();
    mockConsumer.connect.mockRejectedValueOnce(new Error('broker down'));
    await start();
    expect(mockConsumer.disconnect).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(1);
    jest.advanceTimersByTime(2000);
    await Promise.resolve();
    expect(mockConsumer.connect).toHaveBeenCalledTimes(2);
    await consumer.onModuleDestroy();
    await start();
    expect(mockConsumer.connect).toHaveBeenCalledTimes(2);
  });

  it('CRASH khong tu restart thi tu khoi dong lai', async () => {
    const { consumer, start } = setup();
    await start();
    const handler = (mockConsumer.on.mock.calls[0] as unknown[])[1] as (e: { payload: { error: Error; restart: boolean } }) => void;
    handler({ payload: { error: new Error('x'), restart: true } });
    expect(jest.getTimerCount()).toBe(0);
    handler({ payload: { error: new Error('x'), restart: false } });
    expect(jest.getTimerCount()).toBe(1);
    await consumer.onModuleDestroy();
    expect(jest.getTimerCount()).toBe(0);
  });
});
