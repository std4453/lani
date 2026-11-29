import { BatchableEpisodeAtom } from '../batchable-episode-atom';
import { claimEpisodePublication } from './publication';
import { jellyfinNumber } from '@/utils/episode-number';
import { PlayerRefreshService } from './refresh/player-refresh.service';
import { PrismaService } from '@/common/prisma.service';
import { AtomContext, TaskInput } from '@/task/atom';
import { Injectable } from '@nestjs/common';

@Injectable()
export class RefreshPlayerAtom extends BatchableEpisodeAtom {
  readonly wants = [['writeMetadata']] as const;
  constructor(
    private prisma: PrismaService,
    private refresh: PlayerRefreshService,
  ) {
    super();
  }
  protected async runEpisode(
    id: number,
    { episodeId, filePath }: TaskInput,
    context: AtomContext,
  ) {
    await claimEpisodePublication(id, context, true);
    if (!episodeId) throw new Error('剧集已被删除');
    if (!filePath) throw new Error('缺少已导入的视频路径，无法确认播放器条目');
    const episode = await this.prisma.episode.findUnique({
      where: { id: episodeId },
      include: { season: { include: { jellyfinFolder: true } } },
    });
    const movie = episode.season.seasonType === 'MOVIE';
    const jellyfinSeriesId = movie
      ? episode.season.jellyfinFolder.jellyfinId
      : episode.season.jellyfinId;
    if (!jellyfinSeriesId)
      throw new Error('未获取到季度对应的 Jellyfin ID，无法刷新');
    const { season, index } = jellyfinNumber(episode);
    await context.assertActive();
    const key =
      context.entryId === undefined
        ? id
        : `${id}:${context.entryId}:${context.attempt}`;
    try {
      return await context.waitFor(
        this.refresh.enqueue(key, {
          seriesId: jellyfinSeriesId,
          movie,
          filePath,
          season,
          index,
          refreshed: async (refreshStartedAt) => {
            await context.assertActive();
            await context.saveCheckpoint({ refreshStartedAt });
          },
        }),
      );
    } finally {
      this.refresh.remove(key);
    }
  }
}
