import { LibraryType } from '@lani/db';

// 官方 Web 客户端在 addVirtualFolder 前将「混合电影和节目」的 mixed 转为 null，
// 因此空 CollectionType 和显式 mixed 都对应 MIXED。
// https://github.com/jellyfin/jellyfin-web/blob/v12.4/src/components/mediaLibraryCreator/mediaLibraryCreator.js#L61-L67
export function libraryType(
  collection?: string | null,
): LibraryType | undefined {
  switch (collection?.toLowerCase() ?? '') {
    case 'tvshows':
      return 'SHOWS';
    case 'movies':
      return 'MOVIES';
    case '':
    case 'mixed':
      return 'MIXED';
  }
}
