<template>
  <section class="v1-page v1-placeholder">
    <header class="v1-page-head">
      <div>
        <div class="v1-page-kicker">D1 原型 · 占位页</div>
        <h1>{{ title }}</h1>
        <p>{{ description }}</p>
      </div>
      <span class="v1-batch-badge">{{ batch }}</span>
    </header>

    <div class="v1-placeholder-panel">
      <div class="v1-placeholder-index">{{ batch }}</div>
      <div>
        <h2>该模块不在 D1 实现范围</h2>
        <p>
          当前仅验证全局应用壳、共享组件与个人词库页面。此页面不包含真实业务数据、操作或后端调用，
          将在后续设计批次中深化。
        </p>
        <p class="v1-placeholder-note">模拟原型 · 不连接真实服务</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    batch: string
    description: string
  }>(),
  {
    description: '该模块将在后续批次实现。',
  },
)
</script>
