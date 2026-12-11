<template>
  <aside class="v1-sidebar" :class="{ 'is-collapsed': collapsed && !mobile, 'is-mobile': mobile }">
    <router-link to="/v1/vocabulary" class="v1-brand" aria-label="Vocabulary Matrix V1 原型" @click="handleNavigate">
      <span class="v1-brand-mark">VM</span>
      <span v-if="!collapsed || mobile" class="v1-brand-copy">
        <strong>Vocabulary Matrix</strong>
        <span>A5.14 · Daylight</span>
      </span>
    </router-link>

    <nav class="v1-nav" aria-label="一级导航">
      <el-tooltip
        v-for="item in navItems"
        :key="item.name"
        :content="item.label"
        placement="right"
        :disabled="!collapsed || mobile"
        :show-after="250"
      >
        <router-link
          :to="item.path"
          class="v1-nav-item"
          :class="{ active: isActive(item.path) }"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          @click="handleNavigate"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span v-if="!collapsed || mobile" class="v1-nav-label">{{ item.label }}</span>
        </router-link>
      </el-tooltip>
    </nav>

    <div class="v1-side-bottom">
      <RouterLink to="/v1/welcome" class="v1-side-tool">产品介绍 / 登录</RouterLink>
      <V1DisplaySettings />
      <button
        v-if="!mobile"
        type="button"
        class="v1-side-tool"
        :aria-label="collapsed ? '展开侧栏' : '折叠侧栏'"
        @click="prefs.toggleSidebar()"
      >
        <el-icon>
          <Expand v-if="collapsed" />
          <Fold v-else />
        </el-icon>
        <span v-if="!collapsed" class="v1-side-tool-label">折叠侧栏</span>
      </button>
      <p v-if="!collapsed || mobile" class="v1-side-note">原型 · 合成数据</p>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  Collection,
  Document,
  Expand,
  Fold,
  HomeFilled,
  Notebook,
  Reading,
  Setting,
} from '@element-plus/icons-vue'
import V1DisplaySettings from './V1DisplaySettings.vue'
import { useV1Preferences } from '@/v1/stores/preferences'

const props = withDefaults(
  defineProps<{
    mobile?: boolean
    collapsed?: boolean
  }>(),
  { mobile: false, collapsed: false },
)

const emit = defineEmits<{ navigate: [] }>()
const route = useRoute()
const prefs = useV1Preferences()

const collapsed = computed(() => props.collapsed)

const navItems = [
  { name: 'home', label: '首页', path: '/v1/home', icon: HomeFilled },
  { name: 'vocabulary', label: '个人词库', path: '/v1/vocabulary', icon: Collection },
  { name: 'notebooks', label: '单词本', path: '/v1/notebooks', icon: Notebook },
  { name: 'learning', label: '学习中心', path: '/v1/learning', icon: Reading },
  { name: 'documents', label: '文档库', path: '/v1/documents', icon: Document },
  { name: 'settings', label: '系统设置', path: '/v1/settings', icon: Setting },
]

function isActive(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`)
}

function handleNavigate(): void {
  emit('navigate')
}
</script>
