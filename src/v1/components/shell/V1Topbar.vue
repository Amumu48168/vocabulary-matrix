<template>
  <header class="v1-topbar">
    <div class="v1-topbar-left">
      <button type="button" class="v1-icon-button v1-mobile-menu" aria-label="打开导航" @click="$emit('menu')">
        <el-icon><Menu /></el-icon>
      </button>
      <button v-if="chrome.backVisible" type="button" class="v1-topbar-back" aria-label="返回" @click="goBack">‹</button>
      <div class="v1-topbar-title">
        <h1>{{ displayTitle }}</h1>
        <span v-if="displaySubtitle" class="v1-a514-subtitle">{{ displaySubtitle }}</span>
        <button v-if="chrome.searchVisible" type="button" class="v1-topbar-clear-search" aria-label="清除搜索" @click="clearSearch">×</button>
      </div>
    </div>

    <label v-if="chrome.searchVisible" class="v1-topbar-search">
      <svg aria-hidden="true" class="v1-a514-search-icon" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg>
      <input
        ref="searchInput"
        :value="chrome.search"
        type="search"
        :placeholder="chrome.searchPlaceholder"
        aria-label="全局搜索"
        @input="onSearchInput"
      />
      <kbd class="v1-key">/</kbd>
    </label>

    <div class="v1-topbar-right">
      <button v-if="chrome.primaryVisible" type="button" class="v1-button v1-button--primary v1-topbar-primary" @click="runPrimary">
        <span aria-hidden="true">＋</span>{{ chrome.primaryLabel }}
      </button>
      <button type="button" class="studio-theme" :aria-label="prefs.resolvedTheme === 'dark' ? '切换浅色' : '切换深色'"
        @click="prefs.setTheme(prefs.resolvedTheme === 'dark' ? 'light' : 'dark')">
        <el-icon><Sunny v-if="prefs.resolvedTheme === 'dark'" /><Moon v-else /></el-icon>
      </button>
      <button type="button" class="v1-task-entry" aria-label="打开任务中心" @click="$emit('tasks')">
        <span>任务 {{ summary.running }}</span>
        <span v-if="summary.unread" class="v1-task-unread-dot" :title="`${summary.unread} 条未读`">{{ summary.unread }}</span>
      </button>
      <button
        type="button"
        class="v1-avatar"
        :title="account.currentAccount ? `${account.currentAccount.nickname} · 个人账户` : '个人账户'"
        aria-label="打开个人账户设置"
        @click="openAccount"
      >
        <img v-if="account.currentAccount?.avatarDataUrl" :src="account.currentAccount.avatarDataUrl" alt="" />
        <span v-else>{{ avatarText }}</span>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useV1Preferences } from '@/v1/stores/preferences'
import { Moon, Sunny, Menu } from '@element-plus/icons-vue'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import { useV1AccountStore } from '@/v1/account/store'
import { useV1ChromeStore } from '@/v1/stores/chrome'

defineEmits<{ menu: []; tasks: [] }>()

const route = useRoute()
const router = useRouter()
const taskCenter = useV1TaskCenterStore()
const prefs = useV1Preferences()
const account = useV1AccountStore()
const chrome = useV1ChromeStore()
const searchInput = ref<HTMLInputElement | null>(null)
const summary = computed(() => taskCenter.summary)
const displayTitle = computed(() => chrome.title || String(route.meta.title ?? '个人词库'))
const displaySubtitle = computed(() => chrome.subtitle)
const avatarText = computed(() => (account.currentAccount?.nickname ?? 'R').slice(0, 1).toUpperCase())

function onSearchInput(event: Event): void {
  chrome.setSearch((event.target as HTMLInputElement).value)
}

function runPrimary(): void {
  chrome.primaryHandler?.()
}

function goBack(): void {
  if (chrome.backHandler) chrome.backHandler()
  else if (window.history.length > 1) router.back()
  else void router.push('/v1/home')
}

function openAccount(): void {
  void router.push({ path: '/v1/settings', query: { category: 'account' } })
}

function clearSearch(): void {
  chrome.clearSearch()
}

function onShortcut(event: KeyboardEvent): void {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (!chrome.searchVisible) return
  event.preventDefault()
  searchInput.value?.focus()
}

onMounted(() => document.addEventListener('keydown', onShortcut))
onBeforeUnmount(() => document.removeEventListener('keydown', onShortcut))

void taskCenter
</script>
