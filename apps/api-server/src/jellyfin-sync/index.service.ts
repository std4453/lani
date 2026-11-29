import { libraryType } from './library-type';
import { LibraryStructureService } from '@/api/jellyfin';
import { PrismaService } from '@/common/prisma.service';
import {
  acquireAdvisoryTransactionLock,
  AdvisoryLockNamespace,
} from '@/utils/advisory-lock';
import { JellyfinFolder } from '@lani/db';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ID, Mutation, Resolver } from '@nestjs/graphql';

const transactionTimeoutMs = 30_000;
const writeReserveMs = 5_000;

@Injectable()
@Resolver()
export class JellyfinSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JellyfinSyncService.name);

  constructor(private prisma: PrismaService) {}

  @Mutation(() => ID)
  async syncJellyfinFolders() {
    this.logger.log('Syncing jellyfin folders...');

    // 锁等待和远端读取共用期限，留出时间完成数据库对账。
    const readDeadline =
      performance.now() + transactionTimeoutMs - writeReserveMs;
    const { beforeCount, afterCount } = await this.prisma.$transaction(
      async (tx) => {
        await acquireAdvisoryTransactionLock(
          tx,
          AdvisoryLockNamespace.JellyfinFolderSync,
          1,
        );
        // 锁内读取远端快照，避免较早发起的同步用旧列表删除新目录。
        const incoming = await this.readFolders(readDeadline);
        const afterCount = incoming.size;
        this.logger.verbose(`Got ${afterCount} supported Jellyfin folders`);
        const existing = await tx.jellyfinFolder.findMany();
        const removed: number[] = [];
        for (const row of existing) {
          const folder = incoming.get(row.jellyfinId);
          if (!folder) {
            removed.push(row.id);
            continue;
          }
          incoming.delete(row.jellyfinId);
          const { name, location, libraryType } = folder;
          if (
            name !== row.name ||
            location !== row.location ||
            libraryType !== row.libraryType
          ) {
            await tx.jellyfinFolder.update({
              where: { id: row.id },
              data: { name, location, libraryType },
            });
          }
        }
        if (removed.length) {
          // 外键保护仍有作品引用的目录，删除失败时整次同步回滚。
          await tx.jellyfinFolder.deleteMany({
            where: { id: { in: removed } },
          });
        }
        if (incoming.size) {
          await tx.jellyfinFolder.createMany({
            data: [...incoming.values()],
            skipDuplicates: true,
          });
        }
        return { beforeCount: existing.length, afterCount };
      },
      { timeout: transactionTimeoutMs },
    );
    this.logger.log(
      `Synced jellyfin folders: ${beforeCount} folder(s) -> ${afterCount} folder(s)`,
    );

    return 'ok';
  }

  private async readFolders(deadline: number) {
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new Error('等待媒体库同步超时');
    const request = LibraryStructureService.getVirtualFolders();
    const timer = setTimeout(() => request.cancel(), remaining);
    const folders = await request.finally(() => clearTimeout(timer));
    const incoming = new Map<
      string,
      Pick<JellyfinFolder, 'jellyfinId' | 'libraryType' | 'name' | 'location'>
    >();
    for (const { ItemId, Name, CollectionType, Locations } of folders) {
      const type = libraryType(CollectionType);
      const location = Locations?.[0];
      if (!type || !location || location.startsWith('..') || !Name || !ItemId)
        continue;
      incoming.set(ItemId, {
        jellyfinId: ItemId,
        libraryType: type,
        name: Name,
        location,
      });
    }
    return incoming;
  }

  async onApplicationBootstrap() {
    await this.syncJellyfinFolders();
  }
}
