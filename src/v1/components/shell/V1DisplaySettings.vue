<template>
  <el-popover placement="top-start" :width="272" trigger="click" popper-class="v1-popover">
    <template #reference>
      <button type="button" class="v1-side-tool v1-display-settings-trigger" title="显示设置">
        <el-icon><Setting /></el-icon>
        <span class="v1-side-tool-label">显示设置</span>
      </button>
    </template>

    <div class="v1-display-panel">
      <div class="v1-display-head">
        <strong>显示设置</strong>
        <span>仅影响当前设备原型</span>
      </div>
      <div class="v1-display-group">
        <span class="v1-field-label">主题</span>
        <div class="v1-segmented" role="group" aria-label="主题">
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            :class="{ active: prefs.theme === option.value }"
            :aria-pressed="prefs.theme === option.value"
            @click="prefs.setTheme(option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <div class="v1-display-group">
        <span class="v1-field-label">信息密度</span>
        <div class="v1-segmented" role="group" aria-label="信息密度">
          <button
            v-for="option in densityOptions"
            :key="option.value"
            type="button"
            :class="{ active: prefs.density === option.value }"
            :aria-pressed="prefs.density === option.value"
            @click="prefs.setDensity(option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <p class="v1-display-note">主题与密度保存在本机，不会同步到服务端。</p>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { Setting } from '@element-plus/icons-vue'
import { useV1Preferences } from '@/v1/stores/preferences'
import type { V1Density, V1ThemePreference } from '@/v1/types'

const prefs = useV1Preferences()

const themeOptions: Array<{ value: V1ThemePreference; label: string }> = [
  { value: 'system', label: '系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

const densityOptions: Array<{ value: V1Density; label: string }> = [
  { value: 'compact', label: '紧凑' },
  { value: 'standard', label: '标准' },
  { value: 'comfortable', label: '宽松' },
]
</script>
