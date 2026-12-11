import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { EntityRestoredPayload, EVENT_TYPES } from '@app/common-dto';
import { TrashItem, TrashService, restoreRows } from '@app/common-guard';
import { FileMeta } from '../entities/file-meta.entity';
import { FileShare } from '../entities/file-share.entity';
import { FileVersion } from '../entities/file-version.entity';
import { Folder } from '../entities/folder.entity';
import { FolderShare } from '../entities/folder-share.entity';
import { MinioService } from '../minio/minio.service';
import { OutboxService } from '../outbox/outbox.service';

/** 10/12/2026: ban chup tep (kem phien ban, chia se) va thu muc (cay con, chia se). Doan RAG khong chup - lap lai sau. */
export interface FileBundle {
  files: FileMeta[];
  versions: FileVersion[];
  fileShares: FileShare[];
}
export interface FolderBundle extends FileBundle {
  folders: Folder[];
  folderShares: FolderShare[];
}

export async function snapshotFiles(manager: EntityManager, fileIds: string[]): Promise<FileBundle> {
  if (fileIds.length === 0) return { files: [], versions: [], fileShares: [] };
  return {
    files: await manager.find(FileMeta, { where: { id: In(fileIds) } }),
    versions: await manager.find(FileVersion, { where: { fileId: In(fileIds) } }),
    fileShares: await manager.find(FileShare, { where: { fileId: In(fileIds) } }),
  };
}

export async function snapshotFolders(manager: EntityManager, folderIds: string[], fileIds: string[]): Promise<FolderBundle> {
  const folders = await manager.find(Folder, { where: { id: In(folderIds) } });
  return {
    folders: sortParentsFirst(folders),
    folderShares: await manager.find(FolderShare, { where: { folderId: In(folderIds) } }),
    ...(await snapshotFiles(manager, fileIds)),
  };
}

/** Thu muc cha truoc thu muc con de ghi lai khong vi pham khoa ngoai. */
function sortParentsFirst(folders: Folder[]): Folder[] {
  const ids = new Set(folders.map((folder) => folder.id));
  const ordered: Folder[] = [];
  const placed = new Set<string>();
  let pending = [...folders];
  while (pending.length > 0) {
    const ready = pending.filter((folder) => !folder.parentFolderId || !ids.has(folder.parentFolderId) || placed.has(folder.parentFolderId));
    if (ready.length === 0) return [...ordered, ...pending];
    for (const folder of ready) {
      ordered.push(folder);
      placed.add(folder.id);
    }
    pending = pending.filter((folder) => !placed.has(folder.id));
  }
  return ordered;
}

async function restoreFiles(manager: EntityManager, bundle: FileBundle): Promise<void> {
  // Chua lap chi muc RAG cho cac tep vua khoi phuc - job lap chi muc dinh ky se tu xu ly.
  await restoreRows(manager, FileMeta, bundle.files.map((file) => ({ ...file, ragIndexedVersion: null, ragExtractAttemptVersion: null })));
  await restoreRows(manager, FileVersion, bundle.versions);
  await restoreRows(manager, FileShare, bundle.fileShares);
}

/**
 * 10/12/2026: khoi phuc tep/thu muc tu thung rac; tep MinIO chi bi xoa khi muc trong thung rac bi xoa han (purge).
 */
@Injectable()
export class DocumentTrashHandlers implements OnModuleInit {
  private readonly logger = new Logger(DocumentTrashHandlers.name);

  constructor(
    private readonly trashService: TrashService,
    private readonly outboxService: OutboxService,
    private readonly minioService: MinioService,
  ) {}

  onModuleInit(): void {
    this.trashService.register('file', {
      restore: async (manager, item, actorId) => {
        const bundle = item.snapshot as unknown as FileBundle;
        await restoreFiles(manager, bundle);
        await this.emit(manager, item.organizationId, EVENT_TYPES.DOCUMENT_RESTORED, { entityId: bundle.files[0].id, actorId, title: bundle.files[0].fileName });
      },
      purge: (item) => this.removeObjects(item),
    });
    this.trashService.register('folder', {
      restore: async (manager, item, actorId) => {
        const bundle = item.snapshot as unknown as FolderBundle;
        await restoreRows(manager, Folder, bundle.folders);
        await restoreRows(manager, FolderShare, bundle.folderShares);
        await restoreFiles(manager, bundle);
        await this.emit(manager, item.organizationId, EVENT_TYPES.FOLDER_RESTORED, {
          entityId: bundle.folders[0].id,
          actorId,
          title: bundle.folders[0].name,
          childIds: bundle.files.map((file) => file.id),
        });
      },
      purge: (item) => this.removeObjects(item),
    });
  }

  private async removeObjects(item: TrashItem): Promise<void> {
    const bundle = item.snapshot as unknown as FileBundle | null;
    for (const version of bundle?.versions ?? []) {
      await this.minioService.removeObject(version.objectKey).catch((err) => this.logger.warn(`Khong the xoa object MinIO ${version.objectKey}: ${err}`));
    }
  }

  private emit(manager: EntityManager, organizationId: string, eventType: string, payload: EntityRestoredPayload): Promise<void> {
    return this.outboxService.record(manager, { eventType, organizationId, producer: 'document-service', payload: payload as unknown as Record<string, unknown> });
  }
}
