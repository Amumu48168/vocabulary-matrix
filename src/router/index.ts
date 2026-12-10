import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'
import { v1Routes } from '@/v1/router'
import { peekSession } from '@/v1/account/service'

const routes: RouteRecordRaw[] = [
  ...v1Routes,
  {
    path: '/',
    component: AppLayout,
    children: [
      { path: '', redirect: { name: 'home' } },
      {
        path: 'home',
        name: 'home',
        component: () => import('@/views/MatrixHomeView.vue'),
        meta: { title: '词汇矩阵' },
      },
      {
        path: 'documents',
        name: 'documents',
        component: () => import('@/views/InboxView.vue'),
        meta: { title: '待整理' },
      },
      {
        path: 'documents/:documentId/review',
        name: 'document-review',
        component: () => import('@/views/ReviewWorkspaceView.vue'),
        meta: { title: '提取校对', immersive: true },
      },
      {
        path: 'vocabulary',
        name: 'vocabulary',
        component: () => import('@/views/VocabularyLibraryView.vue'),
        meta: { title: '词库' },
      },
      {
        path: 'notebooks',
        name: 'notebooks',
        component: () => import('@/views/NotebookLibraryView.vue'),
        meta: { title: '单词本' },
      },
      {
        path: 'learning',
        name: 'learning',
        component: () => import('@/views/FlashcardLearningView.vue'),
        meta: { title: '学习', immersive: true },
      },
      {
        path: 'statistics',
        name: 'statistics',
        component: () => import('@/views/GrowthView.vue'),
        meta: { title: '成长' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/SettingsView.vue'),
        meta: { title: '设置' },
      },
    ],
  },

  /* ---------- V0.1 页面降级后的兼容跳转 ---------- */
  { path: '/dashboard', redirect: { name: 'home' } },
  { path: '/trash', redirect: { path: '/settings', query: { drawer: 'trash' } } },
  {
    path: '/vocabulary/:wordId',
    redirect: (to) => ({ path: '/vocabulary', query: { word: String(to.params.wordId) } }),
  },
  {
    path: '/notebooks/:notebookId',
    redirect: (to) => ({ path: '/notebooks', query: { notebook: String(to.params.notebookId) } }),
  },
  {
    path: '/extraction',
    redirect: { path: '/documents' },
  },
  {
    path: '/extraction/:documentId',
    redirect: (to) => ({ name: 'document-review', params: { documentId: to.params.documentId } }),
  },

  { path: '/:pathMatch(.*)*', redirect: { name: 'home' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

router.beforeEach((to) => {
  if (!to.path.startsWith('/v1')) return true
  if (to.meta.public) return true
  const session = peekSession()
  if (session.status === 'valid') return true
  return {
    name: 'v1-login',
    query: {
      redirect: to.fullPath,
      ...(session.status === 'expired' || session.status === 'revoked'
        ? { reason: session.status, expected: session.accountId }
        : {}),
    },
  }
})

router.afterEach((to) => {
  const title = (to.meta.title as string | undefined) ?? '词汇矩阵'
  document.title = `${title} · Vocabulary Matrix`
})

export default router
