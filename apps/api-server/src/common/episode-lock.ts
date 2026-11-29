import {
  acquireAdvisoryTransactionLock,
  AdvisoryLockNamespace,
} from '@/utils/advisory-lock';
import { Prisma } from '@lani/db';

/** 剧集互斥供下载和导入发布共用，任务行锁由 AtomContext 管理。 */
export async function lockEpisode(
  tx: Prisma.TransactionClient,
  episodeId: number,
) {
  await acquireAdvisoryTransactionLock(
    tx,
    AdvisoryLockNamespace.EpisodePublication,
    episodeId,
  );
}
