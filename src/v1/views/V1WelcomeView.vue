<template>
  <div class="v1-public-page">
    <header class="v1-public-nav">
      <RouterLink to="/v1/welcome" class="v1-public-brand">
        <span class="v1-brand-mark">VM</span>
        <span><strong>Vocabulary Matrix</strong><small>V1 原型 · 合成账户与数据</small></span>
      </RouterLink>
      <RouterLink to="/v1/login" class="v1-button v1-button--primary">登录 / 注册</RouterLink>
    </header>

    <main class="v1-welcome-main">
      <section class="v1-welcome-hero">
        <span class="v1-welcome-kicker">M2-D6 完整前端原型</span>
        <h1>从阅读到掌握，<br />把词汇整理成一个可复习的系统。</h1>
        <p>
          Vocabulary Matrix 将文档阅读、候选提取、个人词库、笔记本与间隔复习连接在一起。
          本页面为明确标识的前端合成原型，不连接真实后端、词典、微信、短信或邮箱服务。
        </p>
        <div class="v1-welcome-actions">
          <RouterLink to="/v1/login" class="v1-button v1-button--primary">开始使用合成账户</RouterLink>
          <RouterLink to="/v1/login?mode=wechat" class="v1-button v1-button--secondary">模拟微信登录</RouterLink>
        </div>
        <p class="v1-welcome-note">不采集真实凭据；密码不以明文存储；验证码/渠道授权均为测试夹具。</p>
      </section>

      <section class="v1-welcome-preview" aria-label="产品模块预览">
        <article>
          <span>01</span>
          <h2>阅读与提取</h2>
          <p>合成 PDF/TXT 阅读、真实字符选区、候选审核与来源定位。</p>
        </article>
        <article>
          <span>02</span>
          <h2>词库与复习</h2>
          <p>词汇、笔记本、熟练度、间隔复习与共享学习历史。</p>
        </article>
        <article>
          <span>03</span>
          <h2>账户与数据</h2>
          <p>渠道账户、六类设置、词汇导入导出、统一任务中心。</p>
        </article>
        <article>
          <span>04</span>
          <h2>明确边界</h2>
          <p>账户隔离为客户端模拟；真实认证、服务器事务与文件存储留后续阶段。</p>
        </article>
      </section>
    </main>

    <footer class="v1-public-footer">
      <span>Vocabulary Matrix · 合成原型</span>
      <RouterLink to="/home">进入 V0.9 原产品</RouterLink>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { useV1PublicTheme } from '@/v1/composables/useV1PublicTheme'

useV1PublicTheme()
</script>
