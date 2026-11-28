import { Tag } from 'antd';
import { LibraryType } from '@/generated/types';

export const libraryLabels = {
  [LibraryType.Shows]: '节目',
  [LibraryType.Movies]: '电影',
  [LibraryType.Mixed]: '混合',
};
const colors = { SHOWS: 'blue', MOVIES: 'orange', MIXED: 'purple' };
export function LibraryTag({ type }: { type: LibraryType }) {
  return <Tag color={colors[type]}>{libraryLabels[type]}</Tag>;
}
