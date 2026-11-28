import { LibraryType } from '@lani/db';

// Jellyfin 用空 CollectionType 表示混合电影和节目库。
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
