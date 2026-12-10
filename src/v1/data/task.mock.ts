import type { V1TaskItem } from '@/v1/types'

/**
 * D1 顶栏任务抽屉的框架数据。
 * 只用于展示运行/未读分离、四类分区和不确定进度，不代表完整任务业务。
 */
export const V1_TASKS: V1TaskItem[] = [
  {
    id: 'v1-task-01',
    title: 'The Economist · 2026-11.pdf',
    type: '解析',
    stage: '解析文章结构',
    state: 'running',
    progress: null,
    updatedAt: '刚刚',
    unread: true,
  },
  {
    id: 'v1-task-02',
    title: '学术写作高频词.docx',
    type: '提取',
    stage: '提取候选词',
    state: 'running',
    progress: 42,
    updatedAt: '1 分钟前',
    unread: true,
  },
  {
    id: 'v1-task-03',
    title: '商务英语术语表.xlsx',
    type: '导入',
    stage: '等待确认',
    state: 'action',
    progress: null,
    updatedAt: '8 分钟前',
    unread: true,
  },
  {
    id: 'v1-task-04',
    title: '雅思核心词汇-Unit3.pdf',
    type: '解析',
    stage: '排队中',
    state: 'waiting',
    progress: null,
    updatedAt: '12 分钟前',
    unread: false,
  },
  {
    id: 'v1-task-05',
    title: '个人词库导出 · 2026-11',
    type: '导出',
    stage: '已完成',
    state: 'history',
    progress: 100,
    updatedAt: '昨天',
    unread: false,
  },
]

export const V1_TASK_SUMMARY = {
  running: V1_TASKS.filter((task) => task.state === 'running').length,
  unread: V1_TASKS.filter((task) => task.unread).length,
}
