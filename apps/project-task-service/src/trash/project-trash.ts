import { Injectable, OnModuleInit } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { EVENT_TYPES, ProjectRestoredPayload, TaskRestoredPayload } from '@app/common-dto';
import { TrashService, restoreRows } from '@app/common-guard';
import { Project } from '../entities/project.entity';
import { ProjectMember } from '../entities/project-member.entity';
import { Task } from '../entities/task.entity';
import { TaskAssignee } from '../entities/task-assignee.entity';
import { TaskComment } from '../entities/task-comment.entity';
import { TaskStatusHistory } from '../entities/task-status-history.entity';
import { OutboxService } from '../outbox/outbox.service';

/** 10/12/2026: ban chup cong viec kem du lieu con (nguoi duoc giao, binh luan, lich su trang thai). */
export interface TaskBundle {
  tasks: Task[];
  assignees: TaskAssignee[];
  comments: TaskComment[];
  histories: TaskStatusHistory[];
}

export async function snapshotTasks(manager: EntityManager, taskIds: string[]): Promise<TaskBundle> {
  if (taskIds.length === 0) return { tasks: [], assignees: [], comments: [], histories: [] };
  const where = { taskId: In(taskIds) };
  return {
    tasks: await manager.find(Task, { where: { id: In(taskIds) } }),
    assignees: await manager.find(TaskAssignee, { where }),
    comments: await manager.find(TaskComment, { where }),
    histories: await manager.find(TaskStatusHistory, { where }),
  };
}

async function restoreTasks(manager: EntityManager, bundle: TaskBundle): Promise<void> {
  await restoreRows(manager, Task, bundle.tasks);
  await restoreRows(manager, TaskAssignee, bundle.assignees);
  await restoreRows(manager, TaskComment, bundle.comments);
  await restoreRows(manager, TaskStatusHistory, bundle.histories);
}

/**
 * 10/12/2026: khoi phuc du an (kem thanh vien va cong viec) va cong viec tu thung rac, giu nguyen id; phat
 * project.restored/task.restored de analytics bo dau "da xoa" va Document Service dung lai pham vi du an.
 */
@Injectable()
export class ProjectTrashHandlers implements OnModuleInit {
  constructor(
    private readonly trashService: TrashService,
    private readonly outboxService: OutboxService,
  ) {}

  onModuleInit(): void {
    this.trashService.register('project', {
      restore: async (manager, item, actorId) => {
        const snapshot = item.snapshot as unknown as { project: Project; members: ProjectMember[] } & TaskBundle;
        await restoreRows(manager, Project, [snapshot.project]);
        await restoreRows(manager, ProjectMember, snapshot.members);
        await restoreTasks(manager, snapshot);
        const payload: ProjectRestoredPayload = {
          entityId: snapshot.project.id,
          projectId: snapshot.project.id,
          actorId,
          title: snapshot.project.name,
          leadUserId: snapshot.project.leadUserId ?? null,
          memberIds: snapshot.members.map((member) => member.userId),
          childIds: snapshot.tasks.map((task) => task.id),
        };
        await this.emit(manager, item.organizationId, EVENT_TYPES.PROJECT_RESTORED, payload);
      },
    });
    this.trashService.register('task', {
      restore: async (manager, item, actorId) => {
        const snapshot = item.snapshot as unknown as TaskBundle;
        await restoreTasks(manager, snapshot);
        const task = snapshot.tasks[0];
        const payload: TaskRestoredPayload = { entityId: task.id, taskId: task.id, projectId: task.projectId, actorId, title: task.title };
        await this.emit(manager, item.organizationId, EVENT_TYPES.TASK_RESTORED, payload);
      },
    });
  }

  private emit(manager: EntityManager, organizationId: string, eventType: string, payload: object): Promise<void> {
    return this.outboxService.record(manager, { eventType, organizationId, producer: 'project-task-service', payload: payload as unknown as Record<string, unknown> });
  }
}
