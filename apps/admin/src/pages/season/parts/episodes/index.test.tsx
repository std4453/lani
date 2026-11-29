let data: object | undefined;
jest.mock('@apollo/client', () => ({
  ...jest.requireActual('@apollo/client'),
  useQuery: () => ({ data, refetch: jest.fn() }),
}));
jest.mock('@/utils/useEpisodeStatusPolling', () => ({
  useEpisodeStatusPolling: () => ({ refetch: jest.fn() }),
}));
jest.mock('@/utils/useApolloPoll', () => ({ useApolloPoll: jest.fn() }));
jest.mock('@/components/SearchTorrentDialog', () => ({}));
jest.mock('@/store/config', () => ({}));
jest.mock('@/constants/link', () => ({}));
jest.mock('umi', () => ({ Link: () => null }));

import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import { TaskType } from '@/generated/types';
import { DownloadStatusTag } from '@/constants/download-status';
import { Episode } from '../../help';
import { EpisodeStatusTag, useEpisodeStatus } from './index';

it('复用轮询数据未变化的表格，仅合并发生变化的剧集', () => {
  const episodes = [7, 8, 9].map((id) => ({
    id,
    jellyfinEpisodeId: 'old',
    taskStatus: 'AVAILABLE',
  })) as Episode[];
  const container = document.createElement('div');
  let rows: Episode[] = [];
  function Harness() {
    rows = useEpisodeStatus(episodes).rows;
    return null;
  }
  const render = () => {
    act(() => {
      ReactDOM.render(<Harness />, container);
    });
  };
  try {
    data = undefined;
    render();
    expect(rows).toBe(episodes);
    data = {
      allEpisodes: {
        edges: [
          { node: { id: 8, jellyfinEpisodeId: null } },
          { node: { id: 7, jellyfinEpisodeId: 'old' } },
        ],
      },
    };
    render();
    expect(rows[0]).toBe(episodes[0]);
    expect(rows[1]).toMatchObject({
      id: 8,
      jellyfinEpisodeId: null,
      taskStatus: 'DATE_UNKNOWN',
    });
    expect(rows[2]).toBe(episodes[2]);
    const merged = rows;
    render();
    expect(rows).toBe(merged);
  } finally {
    act(() => {
      ReactDOM.unmountComponentAtNode(container);
    });
  }
});

it.each([
  TaskType.Download,
  TaskType.Import,
  TaskType.BatchImport,
  TaskType.BatchDownload,
])('轮询返回 %s 后，状态标签按任务类型打开详情', (type) => {
  data = undefined;
  const open = jest.fn();
  const container = document.createElement('div');
  const episodes = [{ id: 7 }] as Episode[];
  function Harness() {
    const state = useEpisodeStatus(episodes).rows[0];
    return state.taskStatus ? (
      <DownloadStatusTag
        status={state.taskStatus}
        label={state.taskLabel}
        taskId={state.taskId}
        taskType={state.taskType}
        openTaskDetails={open}
      />
    ) : null;
  }
  try {
    act(() => {
      ReactDOM.render(<Harness />, container);
    });
    expect(container.textContent).toBe('');
    data = {
      allEpisodes: {
        edges: [
          {
            node: {
              id: 7,
              jellyfinEpisodeId: null,
              airTime: null,
              tasks: {
                edges: [
                  {
                    node: {
                      id: 42,
                      type,
                      statusSummary: {
                        version: 0,
                        workflow: {
                          status: 'running',
                          currentStepId: 'import',
                          steps: [
                            {
                              id: 'import',
                              atom: 'importFile',
                              title: '导入文件',
                              status: 'running',
                            },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    };
    act(() => {
      ReactDOM.render(<Harness />, container);
    });
    const tag = container.querySelector('.ant-tag');
    expect(tag).not.toBeNull();
    expect(tag!.textContent).toBe('导入文件');
    act(() => {
      tag!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(open).toHaveBeenCalledWith({ taskId: 42, taskType: type });
  } finally {
    act(() => {
      ReactDOM.unmountComponentAtNode(container);
    });
  }
});

it.each([
  TaskType.Download,
  TaskType.Import,
  TaskType.BatchImport,
  TaskType.BatchDownload,
])('季度下载状态通过剧集入口预选 %s 任务', (taskType) => {
  const open = jest.fn();
  const container = document.createElement('div');
  try {
    act(() => {
      ReactDOM.render(
        <EpisodeStatusTag
          episode={
            { id: 7, taskId: 42, taskType, taskStatus: 'RUNNING' } as Episode
          }
          openEpisodeDetails={open}
        />,
        container,
      );
    });
    act(() => {
      container
        .querySelector('.ant-tag')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(open).toHaveBeenCalledWith({ episodeId: 7, taskId: 42 });
  } finally {
    act(() => {
      ReactDOM.unmountComponentAtNode(container);
    });
  }
});
