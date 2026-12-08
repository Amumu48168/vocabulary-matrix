<template>
  <aside class="vm-side">
    <router-link to="/home" class="side-brand">
      <span class="side-logo">
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect width="48" height="48" rx="13" fill="#2563eb" />
          <path d="M13 16h8.5c2.5 0 3.5 1.2 3.5 3.2V34c-1.2-1.4-2.7-2-4.6-2H13z" fill="#ffffff" opacity=".96" />
          <path d="M35 16h-8.5c-2.5 0-3.5 1.2-3.5 3.2V34c1.2-1.4 2.7-2 4.6-2H35z" fill="#ffffff" opacity=".58" />
        </svg>
      </span>
      <span class="side-brand-text">
        <strong>Vocabulary Matrix</strong>
        <span>词汇矩阵</span>
      </span>
    </router-link>

    <nav class="side-nav">
      <router-link
        v-for="item in PRIMARY_NAV"
        :key="item.name"
        :to="item.path"
        class="side-item"
        :class="{ active: isActive(item) }"
      >
        <el-icon><component :is="item.icon" /></el-icon>
        <span class="side-item-label">{{ item.label }}</span>
      </router-link>
    </nav>

    <div class="side-bottom">
      <button type="button" class="side-item side-theme" @click="toggleTheme">
        <el-icon>
          <Sunny v-if="isDark" />
          <Moon v-else />
        </el-icon>
        <span class="side-item-label">{{ isDark ? '浅色模式' : '深色模式' }}</span>
        <span class="side-theme-track" :class="{ on: isDark }" aria-hidden="true"><i></i></span>
      </button>
      <router-link :to="SETTINGS_NAV.path" class="side-item" :class="{ active: route.name === 'settings' }">
        <el-icon><component :is="SETTINGS_NAV.icon" /></el-icon>
        <span class="side-item-label">设置</span>
      </router-link>
      <div class="side-demo">
        <span class="demo-dot"></span>
        <span>演示数据 · 本地存储</span>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { Moon, Sunny } from '@element-plus/icons-vue'
import { PRIMARY_NAV, SETTINGS_NAV, type NavItem } from '@/router/nav'
import { useTheme } from '@/composables/useTheme'

const route = useRoute()
const { isDark, toggleTheme } = useTheme()

const ACTIVE_ALIASES: Record<string, string[]> = {
  documents: ['documents', 'document-review'],
  home: ['home', 'dashboard'],
}

function isActive(item: NavItem): boolean {
  const current = String(route.name ?? '')
  return (ACTIVE_ALIASES[item.name] ?? [item.name]).includes(current)
}
</script>
