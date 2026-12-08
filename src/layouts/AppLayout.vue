<template>
  <!-- 沉浸式页面：学习 / 提取校对，不显示任何导航外壳 -->
  <div v-if="isImmersive" class="vm-immersive">
    <router-view v-slot="{ Component }">
      <component :is="Component" :key="route.fullPath" />
    </router-view>
  </div>

  <div v-else class="vm-shell">
    <AppSidebar />

    <div class="vm-main">
      <!-- 移动端：品牌 + 主题切换 + 打开导航；内容全宽 -->
      <header class="vm-mobilebar">
        <router-link to="/home" class="mobile-brand">
          <span class="side-logo">
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <rect width="48" height="48" rx="13" fill="#2563eb" />
              <path d="M13 16h8.5c2.5 0 3.5 1.2 3.5 3.2V34c-1.2-1.4-2.7-2-4.6-2H13z" fill="#ffffff" opacity=".96" />
              <path d="M35 16h-8.5c-2.5 0-3.5 1.2-3.5 3.2V34c1.2-1.4 2.7-2 4.6-2H35z" fill="#ffffff" opacity=".58" />
            </svg>
          </span>
          <span>Vocabulary Matrix</span>
        </router-link>
        <div class="mobile-actions">
          <button type="button" class="mobile-theme" :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'" @click="toggleTheme">
            <el-icon>
              <Sunny v-if="isDark" />
              <Moon v-else />
            </el-icon>
          </button>
          <button type="button" class="mobile-menu" aria-label="打开导航" @click="navOpen = true">
            <svg viewBox="0 0 20 14" width="20" height="14" fill="none" aria-hidden="true">
              <path d="M1 1h18M1 7h18M1 13h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </header>

      <main class="vm-content">
        <router-view v-slot="{ Component }">
          <transition name="route-fade" mode="out-in">
            <component :is="Component" :key="String(route.name ?? route.path)" />
          </transition>
        </router-view>
      </main>
    </div>

    <!-- 移动端全屏导航：带文字的完整入口，包含设置 -->
    <el-drawer
      v-model="navOpen"
      direction="ltr"
      size="288px"
      :with-header="false"
      class="mobile-nav-drawer"
      append-to-body
    >
      <div class="mobile-nav">
        <div class="mobile-nav-head">
          <router-link to="/home" class="mobile-nav-brand" @click="navOpen = false">
            <span class="side-logo">
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <rect width="48" height="48" rx="13" fill="#2563eb" />
                <path d="M13 16h8.5c2.5 0 3.5 1.2 3.5 3.2V34c-1.2-1.4-2.7-2-4.6-2H13z" fill="#ffffff" opacity=".96" />
                <path d="M35 16h-8.5c-2.5 0-3.5 1.2-3.5 3.2V34c1.2-1.4 2.7-2 4.6-2H35z" fill="#ffffff" opacity=".58" />
              </svg>
            </span>
            <span>Vocabulary Matrix</span>
          </router-link>
          <button type="button" class="mobile-nav-close" aria-label="关闭导航" @click="navOpen = false">
            <el-icon><Close /></el-icon>
          </button>
        </div>

        <nav class="mobile-nav-list">
          <router-link
            v-for="item in PRIMARY_NAV"
            :key="item.name"
            :to="item.path"
            class="mobile-nav-item"
            :class="{ active: isActive(item.name) }"
            @click="navOpen = false"
          >
            <el-icon><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
          </router-link>
        </nav>

        <div class="mobile-nav-foot">
          <button type="button" class="mobile-nav-item mobile-nav-theme" @click="toggleTheme">
            <el-icon>
              <Sunny v-if="isDark" />
              <Moon v-else />
            </el-icon>
            <span>{{ isDark ? '浅色模式' : '深色模式' }}</span>
          </button>
          <router-link
            :to="SETTINGS_NAV.path"
            class="mobile-nav-item"
            :class="{ active: route.name === 'settings' }"
            @click="navOpen = false"
          >
            <el-icon><component :is="SETTINGS_NAV.icon" /></el-icon>
            <span>设置</span>
          </router-link>
          <div class="mobile-nav-note">
            <span class="demo-dot"></span>
            演示数据 · 本地存储
          </div>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Close, Moon, Sunny } from '@element-plus/icons-vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import { PRIMARY_NAV, SETTINGS_NAV } from '@/router/nav'
import { useAppStore } from '@/stores/app'
import { useTheme } from '@/composables/useTheme'

const route = useRoute()
const store = useAppStore()
const isImmersive = computed(() => Boolean(route.meta.immersive))
const navOpen = ref(false)
const { isDark, toggleTheme } = useTheme()

const ACTIVE_ALIASES: Record<string, string[]> = {
  documents: ['documents', 'document-review'],
  home: ['home', 'dashboard'],
}

function isActive(itemName: string): boolean {
  const current = String(route.name ?? '')
  return (ACTIVE_ALIASES[itemName] ?? [itemName]).includes(current)
}

watch(
  () => route.fullPath,
  () => {
    navOpen.value = false
  },
)

function syncMotionPreference() {
  document.documentElement.classList.toggle('reduce-motion', store.settings.reduceMotion)
}

watch(() => store.settings.reduceMotion, syncMotionPreference, { immediate: true })
onMounted(syncMotionPreference)
</script>
