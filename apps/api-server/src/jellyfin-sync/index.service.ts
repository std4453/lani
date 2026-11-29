import { libraryType } from './library-type';
import { LibraryStructureService } from '@/api/jellyfin';
import { PrismaService } from '@/common/prisma.service';
import { JellyfinFolder } from '@lani/db';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ID, Mutation, Resolver } from '@nestjs/graphql';

@Injectable()
@Resolver()
export class JellyfinSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JellyfinSyncService.name);

  constructor(private prisma: PrismaService) {}

  @Mutation(() => ID)
  async syncJellyfinFolders() {
    this.logger.log('Syncing jellyfin folders...');

    const folders = (await LibraryStructureService.getVirtualFolders()).flatMap(
      (folder) => {
        const type = libraryType(folder.CollectionType);
        const location = folder.Locations?.[0];
        if (
          !type ||
          !location ||
          location.startsWith('..') ||
          !folder.Name ||
          !folder.ItemId
        )
          return [];
        return [
          {
            libraryType: type,
            name: folder.Name,
            location,
            jellyfinId: folder.ItemId,
          },
        ];
      },
    );
    this.logger.verbose(`Got ${folders.length} supported Jellyfin folders`);
    const results = await this.prisma.$transaction([
      this.prisma.jellyfinFolder.findMany(),
      // 由于数据库侧设置 ON DELETE NO ACTION，如果这里试图删除用到的folder，会报错
      this.prisma.jellyfinFolder.deleteMany({
        where: {
          jellyfinId: {
            notIn: folders.map(({ jellyfinId }) => jellyfinId),
          },
        },
      }),
      ...folders.map(({ jellyfinId, ...data }) =>
        this.prisma.jellyfinFolder.updateMany({
          where: {
            jellyfinId,
          },
          data,
        }),
      ),
      this.prisma.jellyfinFolder.createMany({
        data: folders,
        skipDuplicates: true,
      }),
      this.prisma.jellyfinFolder.findMany(),
    ]);
    const beforeFolders = results[0] as JellyfinFolder[];
    const afterFolders = results[results.length - 1] as JellyfinFolder[];
    this.logger.log(
      `Synced jellyfin folders: ${beforeFolders.length} folder(s) -> ${afterFolders.length} folder(s)`,
    );

    return 'ok';
  }

  async onApplicationBootstrap() {
    await this.syncJellyfinFolders();
  }
}
