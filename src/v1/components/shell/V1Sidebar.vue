<template>
  <aside class="v1-sidebar" :class="{ 'is-collapsed': collapsed && !mobile, 'is-mobile': mobile }">
    <router-link to="/v1/vocabulary" class="v1-brand" aria-label="Vocabulary Matrix V1 原型" @click="handleNavigate">
      <span class="v1-brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span v-if="!collapsed || mobile" class="v1-brand-copy">
        <strong>Vocabulary<br />Matrix</strong>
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
          class="v1-nav-item" :data-view="item.name"
          :class="{ active: isActive(item.path) }"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          @click="handleNavigate"
        >
          <svg v-if="item.name === 'home'" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 10 12 3l9 7v10H4V10z M9 20v-6h6v6"></path></svg>
          <svg v-if="item.name === 'vocabulary'" aria-hidden="true" viewBox="0 0 24 24"><rect height="16" rx="2" width="16" x="4" y="4"></rect><path d="M4 9h16M9 9v11"></path></svg>
          <svg v-if="item.name === 'notebooks'" aria-hidden="true" viewBox="0 0 24 24"><rect height="18" rx="2" width="14" x="6" y="3"></rect><path d="M3 7h5M3 12h5M3 17h5"></path></svg>
          <svg v-if="item.name === 'learning'" aria-hidden="true" viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5M3 16l9 5 9-5"></path></svg>
          <svg v-if="item.name === 'documents'" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h9l5 5v13H5z M14 3v6h5M8 13h8M8 17h8"></path></svg>
          <svg v-if="item.name === 'settings'" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="2"></circle><path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path></svg>
          <span v-if="!collapsed || mobile" class="v1-nav-label">{{ item.label }}</span>
        </router-link>
      </el-tooltip>
    </nav>

    <div v-if="!mobile" v-show="!collapsed" id="studio-book-rail"></div>
    <div class="v1-side-bottom">
      <RouterLink to="/v1/welcome" class="v1-side-tool v1-side-intro" title="产品介绍 / 登录"><el-icon v-if="collapsed && !mobile"><InfoFilled /></el-icon><span v-else>产品介绍 / 登录</span></RouterLink>
      <details class="v1-sidebar-preferences">
        <summary aria-label="侧栏与显示偏好" title="偏好"><el-icon v-if="collapsed && !mobile"><Setting /></el-icon><span v-else>偏好</span></summary>
        <V1DisplaySettings />
      <button
        v-if="!mobile"
        type="button"
        class="v1-side-tool"
        :aria-label="collapsed ? '展开侧栏' : '折叠侧栏'"
        @click="emit('toggle')"
      >
        <el-icon>
          <Expand v-if="collapsed" />
          <Fold v-else />
        </el-icon>
        <span v-if="!collapsed" class="v1-side-tool-label">折叠侧栏</span>
      </button>
      </details>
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
  Expand, InfoFilled,
  Fold,
  HomeFilled,
  Notebook,
  Reading,
  Setting,
} from '@element-plus/icons-vue'
import V1DisplaySettings from './V1DisplaySettings.vue'

const props = withDefaults(
  defineProps<{
    mobile?: boolean
    collapsed?: boolean
  }>(),
  { mobile: false, collapsed: false },
)

const emit = defineEmits<{ navigate: [], toggle: [] }>()
const route = useRoute()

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
  return route.path === path || route.path.startsWith(`${path}/`) || (path === '/v1/settings' && route.path.startsWith('/v1/data/'))
}

function handleNavigate(): void {
  emit('navigate')
}
</script>
