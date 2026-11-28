import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Int, Mutation, Resolver } from '@nestjs/graphql';
import {
  BaseItemKind,
  ItemFields,
  JellyfinHelp,
  LibraryService,
  MetadataRefreshMode,
  TvShowsService,
} from '@/api/jellyfin';
import { libraryItems } from '@/season-jellyfin/library-items';
import config from '@/config';
import { BatchQueue, QueueEntry } from './batch-queue';
import { mapPath } from '@/utils/path';
import path from 'path';
interface PlayerRequest {
  seriesId: string;
  movie?: boolean;
  filePath: string;
  season: number;
  index: number;
  startedAt?: number;
  refreshed(at: string): Promise<void>;
}
@Injectable()
@Resolver()
export class PlayerRefreshService extends BatchQueue<
  PlayerRequest,
  { jellyfinEpisodeId: string },
  string | number
> {
  @Interval(15000)
  @Mutation(() => Int)
  async refreshAllPlayerWaitingStatus() {
    return this.refresh();
  }
  protected async refreshBatch(
    entries: Map<
      string | number,
      QueueEntry<PlayerRequest, { jellyfinEpisodeId: string }>
    >,
  ) {
    const groups = new Map<string, typeof entries>();
    for (const [id, entry] of entries) {
      const group = groups.get(entry.input.seriesId) ?? new Map();
      group.set(id, entry);
      groups.set(entry.input.seriesId, group);
    }
    let movieScan: Promise<void> | undefined;
    for (const [seriesId, group] of groups) {
      for (const [id, entry] of group) {
        if (this.entries.get(id) !== entry) group.delete(id);
      }
      if (!group.size) continue;
      const movie = group.values().next().value.input.movie;
      try {
        const fresh = [...group.values()].filter(
          (entry) => entry.input.startedAt === undefined,
        );
        if (fresh.length) {
          if (movie) {
            // 文件发现依赖媒体库扫描；即使关闭文件监控，也能发现新片与扩展名变化。
            movieScan ??= LibraryService.refreshLibrary();
            await movieScan;
          } else {
            await JellyfinHelp.refreshItem({
              itemId: seriesId,
              metadataRefreshMode: MetadataRefreshMode.FULL_REFRESH,
              imageRefreshMode: MetadataRefreshMode.FULL_REFRESH,
            });
          }
          const now = Date.now();
          // 一个季度只刷新一次；每个新请求分别记录新的计时起点。
          for (const [id, entry] of group) {
            if (
              entry.input.startedAt !== undefined ||
              this.entries.get(id) !== entry
            )
              continue;
            try {
              await entry.input.refreshed(new Date(now).toISOString());
              entry.input.startedAt = now;
            } catch (error) {
              this.settle(
                id,
                entry,
                error instanceof Error ? error : new Error('更新刷新状态失败'),
              );
            }
          }
        }
        if (![...group].some(([id, entry]) => this.entries.get(id) === entry))
          continue;
        const { Items } = movie
          ? { Items: await libraryItems(seriesId, BaseItemKind.MOVIE) }
          : await TvShowsService.getEpisodes(
              seriesId,
              config.jellyfin.dummyUserId,
              [ItemFields.PATH],
            );
        for (const [id, entry] of group) {
          const { season, index, filePath, startedAt } = entry.input;
          // 刷新是异步的；同集旧条目仍可能存在，必须等到实际发布路径被识别。
          const episode = (Items ?? []).find(
            (item) =>
              (movie ||
                (item.IndexNumber === index &&
                  item.ParentIndexNumber === season)) &&
              !!item.Path &&
              path.resolve(mapPath(config.jellyfin.pathMapping, item.Path)) ===
                path.resolve(filePath),
          );
          if (episode?.Id)
            this.settle(id, entry, { jellyfinEpisodeId: episode.Id });
          else if (
            startedAt !== undefined &&
            Date.now() - startedAt > 5 * 60 * 1000
          )
            this.settle(
              id,
              entry,
              new Error('超过5分钟未被识别，请检查 Jellyfin 设置'),
            );
        }
      } catch (error) {
        for (const [id, entry] of group)
          this.settle(
            id,
            entry,
            error instanceof Error ? error : new Error('Jellyfin 刷新失败'),
          );
      }
    }
  }
}
