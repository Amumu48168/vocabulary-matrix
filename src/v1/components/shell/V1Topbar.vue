<template>
  <header class="v1-topbar">
    <div class="v1-topbar-left">
      <button type="button" class="v1-icon-button v1-mobile-menu" aria-label="打开导航" @click="$emit('menu')">
        <el-icon><Menu /></el-icon>
      </button>
      <div class="v1-breadcrumb" aria-label="当前位置">
        <span>V1 原型</span>
        <span class="v1-breadcrumb-sep">/</span>
        <strong>{{ pageTitle }}</strong>
      </div>
    </div>

    <div class="v1-topbar-right">
      <button type="button" class="v1-task-entry" aria-label="打开任务中心" @click="$emit('tasks')">
        <el-icon><Bell /></el-icon>
        <span class="v1-task-entry-label">任务</span>
        <span class="v1-task-badge" title="运行中任务">{{ summary.running }}</span>
        <span class="v1-task-unread" title="未读任务">{{ summary.unread }}</span>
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
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, Menu } from '@element-plus/icons-vue'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import { useV1AccountStore } from '@/v1/account/store'

defineEmits<{ menu: []; tasks: [] }>()

const route = useRoute()
const router = useRouter()
const taskCenter = useV1TaskCenterStore()
const account = useV1AccountStore()
const pageTitle = computed(() => String(route.meta.title ?? '个人词库'))
const summary = computed(() => taskCenter.summary)
const avatarText = computed(() => (account.currentAccount?.nickname ?? 'V').slice(0, 1).toUpperCase())

function openAccount(): void {
  void router.push({ path: '/v1/settings', query: { category: 'account' } })
}
</script>
