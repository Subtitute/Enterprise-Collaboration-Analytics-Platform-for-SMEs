import { DynamicModule, Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TRASH_OPTIONS, TrashModuleOptions, TrashService } from './trash.service';
import { createTrashController } from './trash.controller';

/**
 * 10/12/2026: thung rac dung chung - service them `TrashItem` vao danh sach entity cua TypeORM va import
 * TrashModule.forRoot({ path: 'trash/<ten>' }); cac service nghiep vu inject TrashService de ghi va dang ky handler.
 */
@Global()
@Module({})
export class TrashModule {
  static forRoot(options: TrashModuleOptions): DynamicModule {
    return {
      module: TrashModule,
      providers: [
        { provide: TRASH_OPTIONS, useValue: options },
        { provide: TrashService, useFactory: (dataSource: DataSource, opts: TrashModuleOptions) => new TrashService(dataSource, opts), inject: [DataSource, TRASH_OPTIONS] },
      ],
      controllers: [createTrashController(options.path)],
      exports: [TrashService],
    };
  }
}
