<template>
  <div class="v1-root studio" :data-space="space" :class="{ 'is-sidebar-collapsed': collapsed }">
    <V1Sidebar
      class="v1-sidebar-desktop"
      :collapsed="collapsed"
      @toggle="compact ? expanded = !expanded : prefs.toggleSidebar()"
      @navigate="mobileNavOpen = false"
    />

    <div class="v1-main">
      <V1Topbar @menu="mobileNavOpen = true" @tasks="taskDrawerOpen = true" />
      <main id="v1-main-content" class="v1-content" tabindex="-1">
        <router-view />
      </main>
    </div>

    <el-drawer
      v-model="mobileNavOpen"
      direction="ltr"
      size="264px"
      :with-header="false"
      class="v1-drawer v1-mobile-nav-drawer"
    >
      <V1Sidebar mobile @navigate="mobileNavOpen = false" />
    </el-drawer>

    <V1TaskDrawer v-model="taskDrawerOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useV1Preferences } from '@/v1/stores/preferences'
import { useV1ChromeStore } from '@/v1/stores/chrome'
import V1Sidebar from '@/v1/components/shell/V1Sidebar.vue'
import V1Topbar from '@/v1/components/shell/V1Topbar.vue'
import V1TaskDrawer from '@/v1/components/shell/V1TaskDrawer.vue'

const prefs = useV1Preferences()
const route = useRoute()
const space = computed(() => route.path.endsWith('/reader') ? 'reader'
  : route.path.includes('/learning/session/') ? 'study' : 'desk')
const compact = computed(() => space.value !== 'desk')
const expanded = ref(false)
const collapsed = computed(() => compact.value ? !expanded.value : prefs.sidebarCollapsed)
watch(space, () => { expanded.value = false })
const chrome = useV1ChromeStore()
const mobileNavOpen = ref(false)
const taskDrawerOpen = ref(false)

const colorSchemeQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
let originalDarkClass = false

function applyV1DocumentState(): void {
  const root = document.documentElement
  root.setAttribute('data-v1-active', '')
  root.setAttribute('data-v1-theme', prefs.resolvedTheme)
  root.setAttribute('data-v1-density', prefs.density)
  // Element Plus 的内置弹层依赖 dark class；只在 V1 激活期间同步。
  root.classList.toggle('dark', prefs.resolvedTheme === 'dark')
}

function syncSystemTheme(): void {
  prefs.systemPrefersDark = colorSchemeQuery?.matches ?? false
}

function cleanupV1DocumentState(): void {
  const root = document.documentElement
  root.removeAttribute('data-v1-active')
  root.removeAttribute('data-v1-theme')
  root.removeAttribute('data-v1-density')
  root.classList.toggle('dark', originalDarkClass)
}

function openTasksFromEvent(): void {
  taskDrawerOpen.value = true
}

function resetChromeForRoute(): void {
  chrome.configure({ title: String(route.meta.title ?? '个人词库'), searchVisible: false })
  chrome.setSearch('')
}

watch(() => route.path, resetChromeForRoute, { immediate: true })

onMounted(() => {
  window.addEventListener('vm-v1:open-tasks', openTasksFromEvent)
  originalDarkClass = document.documentElement.classList.contains('dark')
  syncSystemTheme()
  applyV1DocumentState()
  colorSchemeQuery?.addEventListener('change', syncSystemTheme)
})

watch(
  () => prefs.resolvedTheme,
  () => applyV1DocumentState(),
)
watch(
  () => prefs.density,
  () => applyV1DocumentState(),
)

onBeforeUnmount(() => {
  window.removeEventListener('vm-v1:open-tasks', openTasksFromEvent)
  colorSchemeQuery?.removeEventListener('change', syncSystemTheme)
  cleanupV1DocumentState()
})
</script>
