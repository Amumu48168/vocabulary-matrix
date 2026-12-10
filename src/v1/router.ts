import type { RouteRecordRaw } from 'vue-router'

/**
 * V1 / D1 原型路由。
 *
 * 使用 /v1 命名空间，保留 V0.9 的原始路由和默认入口不动。
 * 非 D1 页面只提供明确的占位页，不提前实现 D2–D6。
 */
export const v1Routes: RouteRecordRaw = {
  path: '/v1',
  component: () => import('@/v1/layouts/V1AppShell.vue'),
  children: [
    { path: '', redirect: { name: 'v1-vocabulary' } },
    {
      path: 'home',
      name: 'v1-home',
      component: () => import('@/v1/views/V1PlaceholderView.vue'),
      meta: { title: '首页' },
      props: {
        title: '首页',
        batch: 'D5',
        description: '目标、继续学习、统计、熟练度与最近记录将在 D5 深化。',
      },
    },
    {
      path: 'vocabulary',
      name: 'v1-vocabulary',
      component: () => import('@/v1/views/V1VocabularyView.vue'),
      meta: { title: '个人词库' },
    },
    {
      path: 'vocabulary/trash',
      name: 'v1-vocabulary-trash',
      component: () => import('@/v1/views/V1WordTrashView.vue'),
      meta: { title: '词汇回收站' },
    },
    {
      path: 'notebooks',
      name: 'v1-notebooks',
      component: () => import('@/v1/views/V1NotebookListView.vue'),
      meta: { title: '笔记本' },
    },
    {
      path: 'notebooks/trash',
      name: 'v1-notebooks-trash',
      component: () => import('@/v1/views/V1NotebookTrashView.vue'),
      meta: { title: '笔记本回收站' },
    },
    {
      path: 'notebooks/:notebookId',
      name: 'v1-notebook-detail',
      component: () => import('@/v1/views/V1NotebookDetailView.vue'),
      meta: { title: '笔记本详情' },
    },
    {
      path: 'learning',
      name: 'v1-learning',
      component: () => import('@/v1/views/V1LearningView.vue'),
      meta: { title: '学习中心' },
    },
    {
      path: 'learning/session/:sessionId',
      name: 'v1-learning-session',
      component: () => import('@/v1/views/V1LearningSessionView.vue'),
      meta: { title: '学习会话' },
    },
    {
      path: 'learning/stats',
      name: 'v1-learning-stats',
      component: () => import('@/v1/views/V1LearningStatsView.vue'),
      meta: { title: '学习统计' },
    },
    {
      path: 'learning/history',
      name: 'v1-learning-history',
      component: () => import('@/v1/views/V1LearningHistoryView.vue'),
      meta: { title: '学习历史' },
    },
    {
      path: 'documents',
      name: 'v1-documents',
      component: () => import('@/v1/views/V1DocumentsView.vue'),
      meta: { title: '文档库' },
    },
    {
      path: 'documents/trash',
      name: 'v1-documents-trash',
      component: () => import('@/v1/views/V1DocumentTrashView.vue'),
      meta: { title: '文档回收站' },
    },
    {
      path: 'documents/:documentId/reader',
      name: 'v1-document-reader',
      component: () => import('@/v1/views/V1DocumentReaderView.vue'),
      meta: { title: '文档阅读器' },
    },
    {
      path: 'settings',
      name: 'v1-settings',
      component: () => import('@/v1/views/V1PlaceholderView.vue'),
      meta: { title: '系统设置' },
      props: {
        title: '系统设置',
        batch: 'D6',
        description: '认证、账户安全、设置作用域、数据与任务将在 D6 深化。',
      },
    },
  ],
}
