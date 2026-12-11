import { IsNull, Repository } from 'typeorm';
import { DeadLetterEnvelope } from '@app/common-dto';
import { FailedEventsService } from './failed-events.service';
import { FailedEvent } from './failed-event.entity';

/**
 * 28/07/2026: unit test FailedEventsService (man hinh "Danh sach su kien loi").
 * 10/12/2026: MongoDB -> PostgreSQL, mock Repository cua TypeORM.
 */
describe('FailedEventsService', () => {
  let service: FailedEventsService;
  let repo: { create: jest.Mock; save: jest.Mock; findAndCount: jest.Mock };

  const envelope: DeadLetterEnvelope = {
    eventId: 'evt-1',
    eventType: 'task.created',
    organizationId: 'org-1',
    sourceService: 'notification-service',
    sourceTopic: 'project-task.events',
    errorType: 'RETRY_EXHAUSTED',
    errorMessage: 'loi',
    attempts: 3,
    rawPayload: '{}',
    failedAt: '2026-12-10T01:00:00.000Z',
  };

  beforeEach(() => {
    repo = {
      create: jest.fn((v: unknown) => v),
      save: jest.fn(async (v: unknown) => v),
      findAndCount: jest.fn().mockResolvedValue([[{ id: 'f1' }], 21]),
    };
    service = new FailedEventsService(repo as unknown as Repository<FailedEvent>);
  });

  it('record: luu envelope, failedAt doi sang Date; cho phep eventId/organizationId = null', async () => {
    await service.record(envelope);
    await service.record({ ...envelope, eventId: null, eventType: null, organizationId: null, errorType: 'MALFORMED_JSON' });

    expect(repo.save.mock.calls[0][0]).toMatchObject({ eventId: 'evt-1', failedAt: new Date('2026-12-10T01:00:00.000Z') });
    expect(repo.save.mock.calls[1][0]).toMatchObject({ eventId: null, organizationId: null });
  });

  it('findForOrganization: to chuc minh + ban ghi khong xac dinh to chuc, moi nhat truoc, phan trang', async () => {
    const result = await service.findForOrganization('org-1', { page: 3, limit: 10 } as never);

    expect(repo.findAndCount).toHaveBeenCalledWith({
      where: [{ organizationId: 'org-1' }, { organizationId: IsNull() }],
      order: { failedAt: 'DESC' },
      skip: 20,
      take: 10,
    });
    expect(result).toMatchObject({ data: [{ id: 'f1' }], meta: { page: 3, limit: 10, total: 21 } });
  });
});
