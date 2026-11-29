import { Season } from '@lani/db';

import { movieYear } from './season-directory';

export function seasonNfo({
  seasonType,
  premiereDate,
  title,
  description,
  tags,
  tvdbId,
  bangumiId,
  dandanplayAnimeId,
  id,
  yearAndSemester,
}: Season) {
  const year =
    seasonType === 'MOVIE'
      ? movieYear({ premiereDate, yearAndSemester })
      : yearAndSemester?.substring(0, 4);
  return {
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
    ...(year ? { year: [year] } : undefined),
  };
}
