import type { RouteRecordRaw } from 'vue-router'

/**
 * V1 / D1 原型路由。
 *
 * 使用 /v1 命名空间，保留 V0.9 的原始路由和默认入口不动。
 * 非 D1 页面只提供明确的占位页，不提前实现 D2–D6。
 */
export const v1Routes: RouteRecordRaw[] = [
  {
    path: '/v1/welcome',
    name: 'v1-welcome',
    component: () => import('@/v1/views/V1WelcomeView.vue'),
    meta: { title: '公开介绍', public: true },
  },
  {
    path: '/v1/login',
    name: 'v1-login',
    component: () => import('@/v1/views/V1LoginView.vue'),
    meta: { title: '登录与注册', public: true },
  },
  {
  path: '/v1',
  component: () => import('@/v1/layouts/V1AppShell.vue'),
  meta: { requiresAuth: true },
  children: [
    { path: '', redirect: { name: 'v1-vocabulary' } },
    {
      path: 'home',
      name: 'v1-home',
      component: () => import('@/v1/views/V1HomeView.vue'),
      meta: { title: '首页' },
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
      component: () => import('@/v1/views/V1SettingsView.vue'),
      meta: { title: '系统设置' },
    },
    {
      path: 'data/import',
      name: 'v1-data-import',
      component: () => import('@/v1/views/V1ImportView.vue'),
      meta: { title: '词汇导入' },
    },
    {
      path: 'data/export',
      name: 'v1-data-export',
      component: () => import('@/v1/views/V1ExportView.vue'),
      meta: { title: '数据导出' },
    },
  ],
  },
]
