import { DealStage, DomainEvent, EVENT_TYPES, TaskStatus } from '@app/common-dto';
import { buildApproverNotificationTemplate, buildBroadcastNotificationTemplate, buildNotificationFromEvent } from './event-notification-builder';

/**
 * Unit test cho ham anh xa event -> notification - Technical_Spec.md muc 10
 * ("Unit test: logic nghiep vu cot loi moi service").
 */
describe('buildNotificationFromEvent', () => {
  it('sinh notification cho user duoc giao viec khi nhan "task.assigned"', () => {
    const event: DomainEvent = {
      eventId: 'evt-1',
      eventType: EVENT_TYPES.TASK_ASSIGNED,
      occurredAt: '2026-07-18T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: {
        taskId: 'task-1',
        projectId: 'project-1',
        assigneeId: 'user-assignee',
        actorId: 'user-actor',
      },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-assignee');
    expect(draft?.type).toBe(EVENT_TYPES.TASK_ASSIGNED);
    expect(draft?.title).toBe('Bạn được giao công việc mới');
    expect(draft?.message).toContain('task-1');
    expect(draft?.payload).toEqual({
      taskId: 'task-1',
      projectId: 'project-1',
      actorId: 'user-actor',
    });
  });

  it('sinh notification cho user duoc chia se tai lieu khi nhan "document.shared"', () => {
    const event: DomainEvent = {
      eventId: 'evt-2',
      eventType: EVENT_TYPES.DOCUMENT_SHARED,
      occurredAt: '2026-07-18T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'document-service',
      payload: {
        fileId: 'file-1',
        sharedWithUserId: 'user-recipient',
        actorId: 'user-actor',
      },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-recipient');
    expect(draft?.type).toBe(EVENT_TYPES.DOCUMENT_SHARED);
    expect(draft?.title).toBe('Tài liệu đã được chia sẻ với bạn');
    expect(draft?.message).toContain('file-1');
    expect(draft?.payload).toEqual({ fileId: 'file-1', actorId: 'user-actor' });
  });

  it('tra ve null cho cac event type khong duoc ho tro', () => {
    const event: DomainEvent = {
      eventId: 'evt-3',
      eventType: 'project.created',
      occurredAt: '2026-07-18T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: { projectId: 'project-1', name: 'Du an', actorId: 'user-actor' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('tra ve null cho eventType hoan toan khong xac dinh', () => {
    const event: DomainEvent = {
      eventId: 'evt-4',
      eventType: 'unknown.event.type',
      occurredAt: '2026-07-18T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'unknown-service',
      payload: {},
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('tra ve null neu payload thieu truong bat buoc (assigneeId rong)', () => {
    const event: DomainEvent = {
      eventId: 'evt-5',
      eventType: EVENT_TYPES.TASK_ASSIGNED,
      occurredAt: '2026-07-18T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: { taskId: 'task-1', projectId: 'project-1', actorId: 'user-actor' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  // 29/08/2026: bo sung - 3 nhanh CRM-lite/HRM-lite (deal.stage_changed, leave_request.approved,
  // leave_request.rejected, them tu 04-05/08/2026) chua tung co test nao, keo branch coverage
  // toan file xuong con 30.76% - la nguyen nhan chinh khien coverageThreshold "branches" (55%)
  // cua notification-service khong dat (thuc te 49.57%) va lam that bai buoc "Unit tests" tren CI
  // (Technical_Spec.md muc 11) du moi assertion hien co van pass. Bo sung du cac nhanh con thieu.
  it('sinh notification khi deal CHOT THANG (toStage=WON, co actorId)', () => {
    const event: DomainEvent = {
      eventId: 'evt-6',
      eventType: EVENT_TYPES.DEAL_STAGE_CHANGED,
      occurredAt: '2026-08-04T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'crm-service',
      payload: {
        dealId: 'deal-1',
        customerId: 'customer-1',
        fromStage: DealStage.NEGOTIATION,
        toStage: DealStage.WON,
        actorId: 'user-actor',
      },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-actor');
    expect(draft?.type).toBe(EVENT_TYPES.DEAL_STAGE_CHANGED);
    expect(draft?.message).toContain('deal-1');
    expect(draft?.payload).toEqual({ dealId: 'deal-1', customerId: 'customer-1', actorId: 'user-actor' });
  });

  it('tra ve null khi deal doi giai doan nhung KHONG PHAI chot thang (vd toStage=PROPOSAL)', () => {
    const event: DomainEvent = {
      eventId: 'evt-7',
      eventType: EVENT_TYPES.DEAL_STAGE_CHANGED,
      occurredAt: '2026-08-04T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'crm-service',
      payload: {
        dealId: 'deal-1',
        customerId: 'customer-1',
        fromStage: DealStage.CONTACTED,
        toStage: DealStage.PROPOSAL,
        actorId: 'user-actor',
      },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('tra ve null neu payload deal.stage_changed thieu actorId du toStage=WON', () => {
    const event: DomainEvent = {
      eventId: 'evt-8',
      eventType: EVENT_TYPES.DEAL_STAGE_CHANGED,
      occurredAt: '2026-08-04T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'crm-service',
      payload: { dealId: 'deal-1', customerId: 'customer-1', fromStage: DealStage.NEGOTIATION, toStage: DealStage.WON },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('sinh notification cho nguoi xin nghi khi yeu cau nghi phep duoc DUYET', () => {
    const event: DomainEvent = {
      eventId: 'evt-9',
      eventType: EVENT_TYPES.LEAVE_REQUEST_APPROVED,
      occurredAt: '2026-08-05T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { leaveRequestId: 'leave-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.LEAVE_REQUEST_APPROVED);
    expect(draft?.message).toContain('leave-1');
    expect(draft?.payload).toEqual({ leaveRequestId: 'leave-1', actorId: 'user-manager' });
  });

  it('tra ve null neu payload leave_request.approved thieu userId', () => {
    const event: DomainEvent = {
      eventId: 'evt-10',
      eventType: EVENT_TYPES.LEAVE_REQUEST_APPROVED,
      occurredAt: '2026-08-05T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { leaveRequestId: 'leave-1', actorId: 'user-manager' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('sinh notification cho nguoi xin nghi khi yeu cau nghi phep bi TU CHOI', () => {
    const event: DomainEvent = {
      eventId: 'evt-11',
      eventType: EVENT_TYPES.LEAVE_REQUEST_REJECTED,
      occurredAt: '2026-08-05T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { leaveRequestId: 'leave-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.LEAVE_REQUEST_REJECTED);
    expect(draft?.message).toContain('leave-1');
    expect(draft?.payload).toEqual({ leaveRequestId: 'leave-1', actorId: 'user-manager' });
  });

  it('tra ve null neu payload leave_request.rejected thieu userId', () => {
    const event: DomainEvent = {
      eventId: 'evt-12',
      eventType: EVENT_TYPES.LEAVE_REQUEST_REJECTED,
      occurredAt: '2026-08-05T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { leaveRequestId: 'leave-1', actorId: 'user-manager' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  // 22/09/2026: bo sung - thong bao cho nguoi phu trach du an (leadUserId) khi Task chuyen sang DONE
  // (xem TasksService.updateStatus(), Project-Task Service, noi dinh kem san leadUserId vao payload).
  it('sinh notification cho nguoi phu trach du an khi Task chuyen sang DONE (co leadUserId)', () => {
    const event: DomainEvent = {
      eventId: 'evt-13',
      eventType: EVENT_TYPES.TASK_STATUS_CHANGED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: {
        taskId: 'task-1',
        projectId: 'project-1',
        fromStatus: TaskStatus.DOING,
        toStatus: TaskStatus.DONE,
        actorId: 'user-actor',
        leadUserId: 'user-lead',
      },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-lead');
    expect(draft?.type).toBe(EVENT_TYPES.TASK_STATUS_CHANGED);
    expect(draft?.message).toContain('task-1');
    expect(draft?.payload).toEqual({ taskId: 'task-1', projectId: 'project-1', actorId: 'user-actor' });
  });

  it('tra ve null khi nguoi hoan thanh Task CUNG LA nguoi phu trach du an (chan tu thong bao cho chinh minh)', () => {
    const event: DomainEvent = {
      eventId: 'evt-15b',
      eventType: EVENT_TYPES.TASK_STATUS_CHANGED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: {
        taskId: 'task-1',
        projectId: 'project-1',
        fromStatus: TaskStatus.DOING,
        toStatus: TaskStatus.DONE,
        actorId: 'user-lead',
        leadUserId: 'user-lead',
      },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('tra ve null khi Task chuyen sang DONE nhung du an chua co nguoi phu trach (leadUserId rong)', () => {
    const event: DomainEvent = {
      eventId: 'evt-14',
      eventType: EVENT_TYPES.TASK_STATUS_CHANGED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: {
        taskId: 'task-1',
        projectId: 'project-1',
        fromStatus: TaskStatus.DOING,
        toStatus: TaskStatus.DONE,
        actorId: 'user-actor',
        leadUserId: null,
      },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  // 22/09/2026: giai trinh/duyet cham cong va tang ca (HRM-lite mo rong).
  it('sinh notification cho nguoi gui khi yeu cau giai trinh cham cong duoc DUYET', () => {
    const event: DomainEvent = {
      eventId: 'evt-16',
      eventType: EVENT_TYPES.ATTENDANCE_ADJUSTMENT_APPROVED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { attendanceAdjustmentId: 'adj-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.ATTENDANCE_ADJUSTMENT_APPROVED);
    expect(draft?.message).toContain('adj-1');
    expect(draft?.payload).toEqual({ attendanceAdjustmentId: 'adj-1', actorId: 'user-manager' });
  });

  it('tra ve null neu payload attendance_adjustment.approved thieu userId', () => {
    const event: DomainEvent = {
      eventId: 'evt-17',
      eventType: EVENT_TYPES.ATTENDANCE_ADJUSTMENT_APPROVED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { attendanceAdjustmentId: 'adj-1', actorId: 'user-manager' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('sinh notification cho nguoi gui khi yeu cau giai trinh cham cong bi TU CHOI', () => {
    const event: DomainEvent = {
      eventId: 'evt-18',
      eventType: EVENT_TYPES.ATTENDANCE_ADJUSTMENT_REJECTED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { attendanceAdjustmentId: 'adj-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.ATTENDANCE_ADJUSTMENT_REJECTED);
  });

  it('sinh notification cho nguoi gui khi yeu cau tang ca duoc DUYET', () => {
    const event: DomainEvent = {
      eventId: 'evt-19',
      eventType: EVENT_TYPES.OVERTIME_REQUEST_APPROVED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { overtimeRequestId: 'ot-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.OVERTIME_REQUEST_APPROVED);
    expect(draft?.message).toContain('ot-1');
    expect(draft?.payload).toEqual({ overtimeRequestId: 'ot-1', actorId: 'user-manager' });
  });

  // 10/12/2026: tinh luong, hop dong lao dong, nghi viec.
  const hrmEvent = (eventType: string, payload: Record<string, unknown>): DomainEvent => ({
    eventId: 'evt-payroll',
    eventType,
    occurredAt: '2026-12-10T01:00:00.000Z',
    organizationId: 'org-1',
    producer: 'hrm-service',
    payload,
  });

  it('phieu luong phat hanh -> thong bao cho nhan vien', () => {
    const draft = buildNotificationFromEvent(hrmEvent(EVENT_TYPES.PAYSLIP_ISSUED, { payslipId: 'ps-1', userId: 'u-1', month: '2026-11', actorId: 'acc' }));
    expect(draft).toMatchObject({ userId: 'u-1', type: EVENT_TYPES.PAYSLIP_ISSUED, payload: { payslipId: 'ps-1', month: '2026-11' } });
    expect(draft?.message).toContain('2026-11');
  });

  it('hop dong sap het han: loi nhan khac nhau cho nhan vien va nguoi lap hop dong', () => {
    const base = { contractId: 'c-1', contractNumber: 'HD-01', employeeUserId: 'u-1', endDate: '2027-01-09', daysLeft: 30 };
    const own = buildNotificationFromEvent(hrmEvent(EVENT_TYPES.CONTRACT_EXPIRING, { ...base, userId: 'u-1' }));
    const hr = buildNotificationFromEvent(hrmEvent(EVENT_TYPES.CONTRACT_EXPIRING, { ...base, userId: 'hr-1' }));
    expect(own?.message).toContain('của bạn');
    expect(hr?.userId).toBe('hr-1');
    expect(hr?.message).toContain('cần gia hạn');
  });

  it('don nghi viec duoc duyet/tu choi -> thong bao cho nguoi nop', () => {
    const payload = { offboardingId: 'off-1', userId: 'u-1', actorId: 'mgr', lastWorkingDate: '2027-01-30' };
    expect(buildNotificationFromEvent(hrmEvent(EVENT_TYPES.OFFBOARDING_APPROVED, payload))?.message).toContain('2027-01-30');
    expect(buildNotificationFromEvent(hrmEvent(EVENT_TYPES.OFFBOARDING_REJECTED, payload))).toMatchObject({ userId: 'u-1', type: EVENT_TYPES.OFFBOARDING_REJECTED });
    expect(buildNotificationFromEvent(hrmEvent(EVENT_TYPES.OFFBOARDING_APPROVED, { offboardingId: 'off-1' }))).toBeNull();
  });

  it('tra ve null neu payload overtime_request.approved thieu userId', () => {
    const event: DomainEvent = {
      eventId: 'evt-20',
      eventType: EVENT_TYPES.OVERTIME_REQUEST_APPROVED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { overtimeRequestId: 'ot-1', actorId: 'user-manager' },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });

  it('sinh notification cho nguoi gui khi yeu cau tang ca bi TU CHOI', () => {
    const event: DomainEvent = {
      eventId: 'evt-21',
      eventType: EVENT_TYPES.OVERTIME_REQUEST_REJECTED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: { overtimeRequestId: 'ot-1', userId: 'user-requester', actorId: 'user-manager' },
    };

    const draft = buildNotificationFromEvent(event);

    expect(draft).not.toBeNull();
    expect(draft?.userId).toBe('user-requester');
    expect(draft?.type).toBe(EVENT_TYPES.OVERTIME_REQUEST_REJECTED);
  });

  it('tra ve null khi Task doi trang thai nhung KHONG PHAI chuyen sang DONE (vd DOING)', () => {
    const event: DomainEvent = {
      eventId: 'evt-15',
      eventType: EVENT_TYPES.TASK_STATUS_CHANGED,
      occurredAt: '2026-09-22T09:30:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: {
        taskId: 'task-1',
        projectId: 'project-1',
        fromStatus: TaskStatus.TODO,
        toStatus: TaskStatus.DOING,
        actorId: 'user-actor',
        leadUserId: 'user-lead',
      },
    };

    expect(buildNotificationFromEvent(event)).toBeNull();
  });
});

// 17/09/2026: bo sung - thong bao toan to chuc (vd cong bo ngay nghi le cong ty).
describe('buildBroadcastNotificationTemplate', () => {
  it('sinh mau thong bao (thieu userId) khi calendar_event.created co type=HOLIDAY', () => {
    const event: DomainEvent = {
      eventId: 'evt-holiday-1',
      eventType: EVENT_TYPES.CALENDAR_EVENT_CREATED,
      occurredAt: '2026-09-17T09:00:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: {
        calendarEventId: 'cal-1',
        title: 'Tet Nguyen Dan',
        type: 'HOLIDAY',
        startDate: '2027-02-05',
        endDate: '2027-02-09',
        actorId: 'admin-1',
      },
    };

    const template = buildBroadcastNotificationTemplate(event);

    expect(template).not.toBeNull();
    expect(template).not.toHaveProperty('userId');
    expect(template?.type).toBe(EVENT_TYPES.CALENDAR_EVENT_CREATED);
    expect(template?.message).toContain('Tet Nguyen Dan');
    expect(template?.payload).toEqual({
      calendarEventId: 'cal-1',
      startDate: '2027-02-05',
      endDate: '2027-02-09',
      actorId: 'admin-1',
    });
  });

  it('tra ve null khi calendar_event.created co type=EVENT (khong phai HOLIDAY)', () => {
    const event: DomainEvent = {
      eventId: 'evt-event-1',
      eventType: EVENT_TYPES.CALENDAR_EVENT_CREATED,
      occurredAt: '2026-09-17T09:00:00.000Z',
      organizationId: 'org-1',
      producer: 'hrm-service',
      payload: {
        calendarEventId: 'cal-2',
        title: 'Hop toan cong ty',
        type: 'EVENT',
        startDate: '2027-03-01',
        endDate: '2027-03-01',
        actorId: 'admin-1',
      },
    };

    expect(buildBroadcastNotificationTemplate(event)).toBeNull();
  });

  it('tra ve null cho cac eventType khac (khong can thong bao toan to chuc)', () => {
    const event: DomainEvent = {
      eventId: 'evt-task-1',
      eventType: EVENT_TYPES.TASK_ASSIGNED,
      occurredAt: '2026-09-17T09:00:00.000Z',
      organizationId: 'org-1',
      producer: 'project-task-service',
      payload: { taskId: 'task-1', projectId: 'project-1', assigneeId: 'user-1', actorId: 'user-2' },
    };

    expect(buildBroadcastNotificationTemplate(event)).toBeNull();
  });
});

// 10/12/2026: mau thong bao cho nguoi duyet (nguoi nhan do KafkaConsumerService tim).
describe('buildApproverNotificationTemplate', () => {
  const event = (eventType: string, payload: Record<string, unknown>): DomainEvent =>
    ({ eventId: 'e-1', eventType, occurredAt: '2026-12-10T00:00:00.000Z', organizationId: 'org-1', producer: 'hrm-service', payload }) as DomainEvent;

  it.each([
    [EVENT_TYPES.LEAVE_REQUEST_CANCELLED, { leaveRequestId: 'lr-1', userId: 'emp-1', actorId: 'emp-1', startDate: '2026-12-15', endDate: '2026-12-16', wasApproved: true }, 'được duyệt trước đó'],
    [EVENT_TYPES.OVERTIME_REQUEST_CREATED, { overtimeRequestId: 'ot-1', userId: 'emp-1', workDate: '2026-12-12', estimatedHours: 2.5 }, '2.5 giờ ngày 12/12/2026'],
    [EVENT_TYPES.ATTENDANCE_ADJUSTMENT_CREATED, { attendanceAdjustmentId: 'adj-1', userId: 'emp-1', workDate: '2026-12-09' }, 'ngày 09/12/2026'],
  ])('%s: tra ve mau kem nguoi gui', (eventType, payload, text) => {
    const built = buildApproverNotificationTemplate(event(eventType, payload));
    expect(built?.requesterId).toBe('emp-1');
    expect(built?.template).toMatchObject({ type: eventType, payload: expect.objectContaining({ requesterId: 'emp-1' }) });
    expect(built?.template.message).toContain(text);
  });

  it('don nghi moi ghi ro buoi khi nghi nua ngay', () => {
    const msg = (extra: Record<string, unknown>, end = '2026-12-16') =>
      buildApproverNotificationTemplate(event(EVENT_TYPES.LEAVE_REQUEST_CREATED, { leaveRequestId: 'lr-1', userId: 'emp-1', startDate: '2026-12-14', endDate: end, ...extra }))?.template.message;
    expect(msg({ startAfternoon: true, endMorning: true })).toContain('từ chiều 14/12/2026 đến sáng 16/12/2026');
    expect(msg({ startAfternoon: true }, '2026-12-14')).toContain('buổi chiều 14/12/2026');
    expect(msg({}, '2026-12-14')).toContain('ngày 14/12/2026');
  });

  it('thieu userId hoac su kien khac: null', () => {
    expect(buildApproverNotificationTemplate(event(EVENT_TYPES.LEAVE_REQUEST_CREATED, {}))).toBeNull();
    expect(buildApproverNotificationTemplate(event(EVENT_TYPES.TASK_ASSIGNED, { assigneeId: 'x' }))).toBeNull();
  });
});
