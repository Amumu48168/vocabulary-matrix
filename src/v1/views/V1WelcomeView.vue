<template>
  <div class="v1-public-page v1-welcome-page">
    <main class="v1-public-center">
      <section class="v1-welcome-card">
        <span class="v1-public-eyebrow">Vocabulary Matrix</span>
        <h1>让词汇积累成为日常。</h1>
        <p class="v1-public-lead">
          个人词库、单词本、文档阅读与学习复习，在一个清透的工作空间中自然衔接。
        </p>
        <RouterLink to="/v1/login" class="v1-button v1-button--primary v1-public-cta">开始体验</RouterLink>
        <div class="v1-public-links">
          <RouterLink to="/v1/login?mode=wechat">模拟微信登录</RouterLink>
          <RouterLink to="/home">进入 V0.9 原产品</RouterLink>
        </div>
        <p class="v1-public-note">独立界面原型 · 合成数据 · 非真实服务</p>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { useV1PublicTheme } from '@/v1/composables/useV1PublicTheme'

useV1PublicTheme()
</script>
