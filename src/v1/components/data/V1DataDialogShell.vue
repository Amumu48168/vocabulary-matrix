<template>
  <V1SettingsView initial-category="data" />
  <el-dialog
    :model-value="true"
    :title="title"
    :width="wide ? 'min(960px, calc(100vw - 24px))' : 'min(430px, calc(100vw - 24px))'"
    class="v1-dialog v1-a514-data-dialog"
    append-to-body
    align-center
    :close-on-click-modal="false"
    @update:model-value="close"
  >
    <slot />
  </el-dialog>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import V1SettingsView from '@/v1/views/V1SettingsView.vue'

defineProps<{ title: string; wide?: boolean }>()
const router = useRouter()

function close(value: boolean): void {
  if (!value) void router.replace({ path: '/v1/settings', query: { category: 'data' } })
}
</script>
