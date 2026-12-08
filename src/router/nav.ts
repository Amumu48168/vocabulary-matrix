import type { Component } from 'vue'
import { Collection, FolderOpened, Notebook, Setting, TrendCharts } from '@element-plus/icons-vue'

export interface NavItem {
  name: string
  label: string
  path: string
  icon: Component
  description: string
}

/** 一级导航：词汇矩阵 / 单词本 / 待整理 / 成长；设置固定在底部。 */
export const PRIMARY_NAV: NavItem[] = [
  { name: 'home', label: '词汇矩阵', path: '/home', icon: Collection, description: '你的个人词汇矩阵' },
  { name: 'notebooks', label: '单词本', path: '/notebooks', icon: Notebook, description: '按主题组织词汇与学习' },
  { name: 'documents', label: '待整理', path: '/documents', icon: FolderOpened, description: '上传资料、提取与校对' },
  { name: 'statistics', label: '成长', path: '/statistics', icon: TrendCharts, description: '积累、变化与回顾' },
]

export const SETTINGS_NAV: NavItem = {
  name: 'settings',
  label: '设置',
  path: '/settings',
  icon: Setting,
  description: '偏好、数据与关于',
}

/** 从一级导航降级为工作区 / 抽屉的页面（用于设置页说明与评审） */
export const SECONDARY_ENTRIES = [
  { label: '词汇详情', type: '右侧抽屉', entry: '词汇矩阵中点击任一单词' },
  { label: '单词本详情', type: '右侧抽屉', entry: '单词本中打开任一单词本' },
  { label: '提取校对', type: '专注工作区', entry: '待整理中点击任一资料' },
  { label: '学习 / 复习', type: '沉浸模式', entry: '点击词汇矩阵顶部的「学习」' },
  { label: '最近删除', type: '右侧抽屉', entry: '设置 → 数据 → 最近删除' },
]
