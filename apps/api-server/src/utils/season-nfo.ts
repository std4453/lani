import { SeasonWithJellyfinFolder } from '@/types/entities';
import config from '@/config';
import { mapPath } from './path';
import { resolveSeasonPath } from './season-directory';
import { writeXMLFileIdempotent } from './idempotency';
import path from 'path';

export async function writeSeasonNfo({
  animeType,
  title,
  directory,
  description,
  tags,
  tvdbId,
  bangumiId,
  dandanplayAnimeId,
  id,
  yearAndSemester,
  jellyfinFolder: { location: jellyfinFolderRoot },
}: SeasonWithJellyfinFolder) {
  const seasonRoot = mapPath(config.jellyfin.pathMapping, jellyfinFolderRoot);
  const nfoPath = path.join(
    resolveSeasonPath(seasonRoot, directory ?? ''),
    animeType === 'MOVIE' ? 'movie.nfo' : 'tvshow.nfo',
  );
  // https://kodi.wiki/view/NFO_files/TV_shows
  const modified = await writeXMLFileIdempotent(
    nfoPath,
    {
      title: [title],
      ...(description ? { plot: [description] } : undefined),
      tag: tags,
      uniqueid: [
        {
          $: {
            type: 'lani',
            default: 'true',
          },
          _: id,
        },
        tvdbId
          ? {
              $: {
                type: 'tvdb',
              },
              _: tvdbId,
            }
          : undefined,
        bangumiId
          ? {
              $: {
                type: 'bangumi',
              },
              _: bangumiId,
            }
          : undefined,
        dandanplayAnimeId
          ? { $: { type: 'DanmuID' }, _: `dandan:${dandanplayAnimeId}` }
          : undefined,
      ].filter(Boolean),
      ...(yearAndSemester
        ? { year: [yearAndSemester.substring(0, 4)] }
        : undefined),
    },
    {
      rootType: animeType === 'MOVIE' ? 'movie' : 'tvshow',
      removeKeys: ['uniqueid', 'uniqueId'],
    },
  );
  return { modified, nfoPath };
}
