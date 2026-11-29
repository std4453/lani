jest.mock('@/api/jellyfin', () => ({
  LibraryStructureService: { getVirtualFolders: jest.fn() },
}));
jest.mock('@/common/prisma.service', () => ({ PrismaService: class {} }));
import { LibraryStructureService } from '@/api/jellyfin';
import { JellyfinSyncService } from './index.service';

const remote = {
  Name: '电影',
  ItemId: 'movie',
  Locations: ['/media'],
  CollectionType: 'movies',
};
const stored = {
  id: 3458,
  displayId: 5,
  name: '电影',
  jellyfinId: 'movie',
  location: '/media',
  libraryType: 'MOVIES',
  isHidden: true,
};
function setup(rows = [stored]) {
  const tx = {
    $executeRaw: jest.fn(),
    jellyfinFolder: {
      findMany: jest.fn().mockResolvedValue(rows),
      createMany: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const service = new JellyfinSyncService({
    $transaction: (fn) => fn(tx),
  } as any);
  return { tx, service };
}
const list = LibraryStructureService.getVirtualFolders as jest.Mock;

it('获取同步锁后再读取目录，重复同步不写入', async () => {
  const { tx, service } = setup();
  list.mockClear().mockResolvedValue([]);
  let release!: () => void;
  const lock = new Promise<void>((resolve) => {
    release = resolve;
  });
  tx.$executeRaw.mockReturnValue(lock);
  const sync = service.syncJellyfinFolders();
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
  expect(list).not.toHaveBeenCalled();
  expect(tx.jellyfinFolder.findMany).not.toHaveBeenCalled();
  // 等锁期间远端已新增此目录，较旧的空列表不能删除它。
  list.mockResolvedValue([remote, remote]);
  release();
  await sync;
  expect(tx.jellyfinFolder.findMany).toHaveBeenCalledTimes(1);
  expect(tx.jellyfinFolder.createMany).not.toHaveBeenCalled();
  expect(tx.jellyfinFolder.update).not.toHaveBeenCalled();
  expect(tx.jellyfinFolder.deleteMany).not.toHaveBeenCalled();
});

it('只更新媒体库属性，同批重复的新目录只插入一次', async () => {
  const { tx, service } = setup();
  const fresh = { ...remote, ItemId: 'new' };
  list.mockResolvedValue([
    { ...remote, Name: '新名称', Locations: ['/new'], CollectionType: null },
    fresh,
    fresh,
  ]);
  await service.syncJellyfinFolders();
  expect(tx.jellyfinFolder.update).toHaveBeenCalledWith({
    where: { id: 3458 },
    data: { name: '新名称', location: '/new', libraryType: 'MIXED' },
  });
  expect(tx.jellyfinFolder.createMany).toHaveBeenCalledWith({
    data: [
      {
        jellyfinId: 'new',
        name: '电影',
        location: '/media',
        libraryType: 'MOVIES',
      },
    ],
    skipDuplicates: true,
  });
});

it('删除被引用的目录失败时传播错误并中止插入', async () => {
  const { tx, service } = setup();
  list.mockResolvedValue([{ ...remote, ItemId: 'new' }]);
  tx.jellyfinFolder.deleteMany.mockRejectedValue(new Error('foreign key'));
  await expect(service.syncJellyfinFolders()).rejects.toThrow('foreign key');
  expect(tx.jellyfinFolder.deleteMany).toHaveBeenCalledWith({
    where: { id: { in: [3458] } },
  });
  expect(tx.jellyfinFolder.createMany).not.toHaveBeenCalled();
});

it('远端请求超出剩余时间时取消请求并停止对账', async () => {
  jest.useFakeTimers();
  try {
    const { tx, service } = setup();
    let rejectRequest!: (error: Error) => void;
    const request = Object.assign(
      new Promise<never>((_, reject) => {
        rejectRequest = reject;
      }),
      {
        cancel: jest.fn(() => rejectRequest(new Error('Request aborted'))),
      },
    );
    let started!: () => void;
    const reading = new Promise<void>((resolve) => {
      started = resolve;
    });
    list.mockImplementationOnce(() => {
      started();
      return request;
    });
    // 锁等待占用 15 秒，远端请求可用的时间随之缩短。
    tx.$executeRaw.mockImplementation(() => {
      jest.advanceTimersByTime(15_000);
    });
    const sync = service.syncJellyfinFolders();
    await reading;
    jest.advanceTimersByTime(10_000);
    await expect(sync).rejects.toThrow('Request aborted');
    expect(request.cancel).toHaveBeenCalledTimes(1);
    expect(tx.jellyfinFolder.findMany).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});
