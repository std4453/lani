import {
  BaseItemKind,
  BaseItemDto,
  ItemFields,
  JellyfinHelp,
} from '@/api/jellyfin';
import config from '@/config';

export async function libraryItems(
  jellyfinFolderId: string,
  kind: BaseItemKind,
): Promise<BaseItemDto[]> {
  const result: BaseItemDto[] = [];
  const limit = 100;
  for (let startIndex = 0; ; ) {
    const page = await JellyfinHelp.getItems({
      userId: config.jellyfin.dummyUserId,
      parentId: jellyfinFolderId,
      recursive: true,
      includeItemTypes: [kind],
      fields: [ItemFields.PATH, ItemFields.PROVIDER_IDS],
      startIndex,
      limit,
      enableTotalRecordCount: true,
    });
    const items = page.Items ?? [];
    result.push(...items);
    startIndex += items.length;
    if (
      !items.length ||
      (page.TotalRecordCount != null
        ? startIndex >= page.TotalRecordCount
        : items.length < limit)
    )
      break;
  }
  return result;
}
