<template>
  <div class="v1-public-page v1-auth-page">
    <header class="v1-public-nav">
      <div class="v1-public-brand"><span class="v1-brand-mark">VM</span>
        <span><strong>Vocabulary Matrix</strong><small>本机联调 · 仅限合成数据</small></span>
      </div>
    </header>
    <main class="v1-auth-main">
      <section class="v1-auth-intro">
        <span class="v1-welcome-kicker">统一账户</span>
        <h1>个人词库与学习</h1>
        <p>连接本机 PostgreSQL。个人测试库重启保留数据，临时库退出清空。请勿输入真实密码或私人资料。</p>
        <p>点击工作台右上角头像可退出。未接入的功能不会写入模拟数据。</p>
      </section>
      <form class="v1-auth-card" @submit.prevent="login">
        <h1 class="v1-auth-title">{{ invite ? '启用测试账户' : '登录' }}</h1>
        <div class="v1-auth-block">
          <label class="v1-form-row"><span>测试账户</span><select v-model="alias" :disabled="!!invite"><option>A</option><option>B</option></select></label>
          <label class="v1-form-row"><span>临时密码</span>
            <input v-model="password" placeholder="15–128 个字符" type="password" autocomplete="off" required />
          </label>
          <p v-if="error" role="alert" class="v1-form-error">{{error}}</p>
          <button class="v1-button v1-button--primary" :disabled="busy">{{invite ? '启用并进入' : '登录'}}</button>
        </div>
      </form>
    </main>
  </div>
</template>
<script setup>
import {ref} from 'vue'
import {api,channel} from './client'
const [name,invite]=location.hash.slice(1).split('.')
history.replaceState(null,'','/v1/login')
const alias=ref(name==='B'?'B':'A'), password=ref(''), busy=ref(false), error=ref('')
async function login(){
  if(busy.value)return
  busy.value=true
  try{
    await api('access',{alias:alias.value,password:password.value,invite:invite||''})
    channel.postMessage('changed')
    location.replace('/v1/vocabulary')
  }catch(e){error.value=e.message}
  finally{password.value='';busy.value=false}
}
</script>
