import { Season } from '@lani/db';

export function seasonNfo({
  title,
  description,
  tags,
  tvdbId,
  bangumiId,
  dandanplayAnimeId,
  id,
  yearAndSemester,
}: Season) {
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
    ...(yearAndSemester
      ? { year: [yearAndSemester.substring(0, 4)] }
      : undefined),
  };
}
