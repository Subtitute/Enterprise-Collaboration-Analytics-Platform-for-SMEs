import { EVENT_TYPES } from '@app/common-dto';
import { Project } from '../entities/project.entity';
import { ProjectMember } from '../entities/project-member.entity';
import { Task } from '../entities/task.entity';
import { TaskAssignee } from '../entities/task-assignee.entity';
import { ProjectTrashHandlers } from './project-trash';

// 10/12/2026: khoi phuc du an/cong viec tu thung rac.
describe('ProjectTrashHandlers', () => {
  function setup() {
    const trash = { register: jest.fn() };
    const outbox = { record: jest.fn() };
    new ProjectTrashHandlers(trash as any, outbox as any).onModuleInit();
    const handler = (type: string) => trash.register.mock.calls.find(([t]: [string]) => t === type)[1];
    return { handler, outbox };
  }

  it('du an: ghi lai du an truoc, roi thanh vien, cong viec, nguoi duoc giao; phat project.restored kem thanh vien', async () => {
    const { handler, outbox } = setup();
    const manager = { insert: jest.fn() };
    const snapshot = {
      project: { id: 'p1', name: 'Dự án A', leadUserId: 'u-lead' },
      members: [{ projectId: 'p1', userId: 'u1' }],
      tasks: [{ id: 't1', projectId: 'p1' }],
      assignees: [{ taskId: 't1', userId: 'u1' }],
      comments: [],
      histories: [],
    };
    await handler('project').restore(manager, { organizationId: 'org', snapshot }, 'actor');
    expect(manager.insert.mock.calls.map(([entity]: [unknown]) => entity)).toEqual([Project, ProjectMember, Task, TaskAssignee]);
    expect(outbox.record).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({ eventType: EVENT_TYPES.PROJECT_RESTORED, payload: expect.objectContaining({ projectId: 'p1', leadUserId: 'u-lead', memberIds: ['u1'], childIds: ['t1'] }) }),
    );
  });

  it('cong viec: phat task.restored kem du an', async () => {
    const { handler, outbox } = setup();
    const manager = { insert: jest.fn() };
    await handler('task').restore(manager, { organizationId: 'org', snapshot: { tasks: [{ id: 't1', projectId: 'p1', title: 'Việc A' }], assignees: [], comments: [], histories: [] } }, 'actor');
    expect(outbox.record).toHaveBeenCalledWith(manager, expect.objectContaining({ eventType: EVENT_TYPES.TASK_RESTORED, payload: expect.objectContaining({ taskId: 't1', projectId: 'p1' }) }));
  });
});
