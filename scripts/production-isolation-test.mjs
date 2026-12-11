import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Production preview only; fresh browser profile; use ordinary mock auth UI, never test bridge.
async function run(){
  const BASE_URL=process.env.BASE_URL??'http://127.0.0.1:4173';
  const CDP_URL=process.env.CDP_URL??'http://127.0.0.1:9400';
  const evidence=process.env.EVIDENCE_DIR??'.tmp/production-isolation';
  await mkdir(evidence,{recursive:true});
  const results=[];
  function record(name,pass,detail=''){results.push({name,pass:Boolean(pass),detail});console.log(`${pass?'PASS':'FAIL'}  ${name}${detail?' — '+detail:''}`)}
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const targets=await (await fetch(CDP_URL+'/json/list')).json();
  const page=targets.find(t=>t.type==='page');
  if(!page)throw Error('No CDP page');
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  let id=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))})}
  async function evaluate(fn,...args){const expression=`(${fn.toString()})(...${JSON.stringify(args)})`;const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
  async function wait(fn,args=[],ms=10000){let end=Date.now()+ms;while(Date.now()<end){try{if(await evaluate(fn,...args))return true}catch{}await sleep(100)}throw Error('Timed out: '+fn.toString().slice(0,180)+' '+JSON.stringify(args))}
  async function navigate(path,selector,expected=path.split('?')[0]){await send('Page.navigate',{url:BASE_URL+path});await sleep(250);await wait((p,s)=>location.pathname===p&&Boolean(document.querySelector(s)),[expected,selector]);await sleep(250)}
  async function click(selector){await wait(s=>Boolean(document.querySelector(s)),[selector]);if(!await evaluate(s=>{const e=document.querySelector(s);if(!e||e.disabled||!e.getClientRects().length)return false;e.click();return true},selector))throw Error('Not clickable: '+selector)}
  async function clickText(label,selector='button'){await wait((l,s)=>[...document.querySelectorAll(s)].some(e=>e.textContent.trim()===l&&!e.disabled&&e.getClientRects().length),[label,selector]);await evaluate((l,s)=>[...document.querySelectorAll(s)].find(e=>e.textContent.trim()===l&&!e.disabled&&e.getClientRects().length).click(),label,selector)}
  async function input(selector,value){await wait(s=>Boolean(document.querySelector(s)),[selector]);await evaluate((s,v)=>{const e=document.querySelector(s);const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))},selector,value)}
  async function screenshot(name){const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(evidence,name+'.png'),Buffer.from(r.data,'base64'))}
  async function scan(name){const state=await evaluate(()=>{const selectors='.v1-demo-panel,.v1-home-debug,.v1-doc-debug,.v1-trash-debug,.v1-session-debug,.v1-settings-debug,.v1-dialog-debug';const bad=[...document.querySelectorAll(selectors)].map(e=>e.className);const controls=[...document.querySelectorAll('button,summary,label,[role="button"],[tabindex]')].map(e=>(e.innerText||e.textContent||'').trim().replace(/\s+/g,' ')).filter(t=>/^(调试|调试控制|异常模拟|模拟(?:加载|查询|保存|统计局部|最近记录|学习设置保存)失败|模拟目标失效|模拟版本冲突|模拟响应丢失|下次(?:笔记)?保存失败)(?:$|[（( ])/u.test(t));return {bad,controls,emptyHint:document.body.textContent.includes('或用调试控制'),bridge:typeof window.__VM_V1_TEST__!=='undefined',path:location.pathname}});
    record('生产 DOM 无调试控件：'+name,!state.bad.length&&!state.controls.length&&!state.emptyHint&&!state.bridge,JSON.stringify(state));await screenshot(name);
  }
  try{
    await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await navigate('/v1/home','.v1-auth-tabs','/v1/login');
    const anonymous=await evaluate(()=>({bridge:'__VM_V1_TEST__' in window,account:localStorage.getItem('vm-v1-active-account-v1'),fixture:(localStorage.getItem('vm-v1-account-registry-v1')||'').includes('v1-user-fixture')}));
    record('生产匿名路由守卫、无自动 fixture/测试桥',!anonymous.bridge&&!anonymous.account&&!anonymous.fixture,JSON.stringify(anonymous));
    await navigate('/v1/vocabulary','.v1-auth-tabs','/v1/login');
    record('生产词库匿名路由守卫',await evaluate(()=>location.pathname==='/v1/login'));
    await navigate('/home','#app');
    await wait(()=>Boolean(document.querySelector('#app')?.innerText.trim()));
    record('V0.9 生产预览正常挂载且无 V1 壳/桥',await evaluate(()=>!document.querySelector('.v1-root')&&!('__VM_V1_TEST__' in window)));
    await navigate('/v1/login','.v1-auth-tabs');
    await clickText('手机号','.v1-auth-tabs button');
    await input('.v1-auth-form .v1-form-row input','13500001234');
    await clickText('获取模拟验证码');await sleep(250);
    await clickText('验证码登录 / 注册');
    await wait(()=>Boolean(document.querySelector('.v1-auth-unbound')));
    await clickText('创建全新空账户');
    await wait(()=>location.pathname==='/v1/home'&&Boolean(document.querySelector('.v1-home-page')));
    record('通过正式模拟认证 UI 创建非 fixture 账户',await evaluate(()=>{const a=localStorage.getItem('vm-v1-active-account-v1');return Boolean(a)&&a!=='v1-user-fixture'&&!('__VM_V1_TEST__' in window)}));
    await scan('home');
    const routes=[['/v1/vocabulary','.v1-vocabulary','vocabulary-empty'],['/v1/vocabulary/trash','.v1-page','word-trash'],['/v1/notebooks/trash','.v1-page','notebook-trash'],['/v1/documents','.v1-page','documents'],['/v1/documents/trash','.v1-page','document-trash'],['/v1/learning/history','.v1-page','learning-history'],['/v1/settings?category=vocabulary','.v1-settings-section','settings-vocabulary'],['/v1/settings?category=learning','.v1-settings-section','settings-learning']];
    for(const [path,selector,name] of routes){await navigate(path,selector);if(name==='settings-vocabulary'||name==='settings-learning')await wait(t=>document.querySelector('.v1-settings-section h2')?.textContent.includes(t),[name==='settings-vocabulary'?'词汇与词典':'学习偏好']);await scan(name)}
    await navigate('/v1/vocabulary','.v1-vocabulary');await clickText('＋添加词汇','.v1-topbar-primary');await wait(()=>Boolean(document.querySelector('.v1-add-query input')?.getClientRects().length));await scan('add-word-dialog');
    await input('.v1-add-query input','productionprobe');await clickText('模拟查询');await wait(()=>document.querySelector('.v1-definition-input-row input')?.value?.includes('productionprobe'));
    await clickText('保存（模拟）');await wait(()=>[...document.querySelectorAll('.v1-library-table tbody tr')].some(e=>e.textContent.includes('productionprobe')));
    // Fresh account has no notebooks: create an actual target via the visible topbar before batch verification.
    await navigate('/v1/notebooks','.v1-notebooks-page');await clickText('＋新建单词本','.v1-topbar-primary');await input('input[placeholder="例如：雅思阅读核心词"]','Production probe notebook');await clickText('保存（模拟）');await wait(()=>[...document.querySelectorAll('.v1-notebook-card')].some(e=>e.textContent.includes('Production probe notebook')));
    await navigate('/v1/vocabulary','.v1-vocabulary');await click('.v1-library-table tbody input[type="checkbox"]');await clickText('批量加入单词本','.v1-selection-actions button');await wait(()=>Boolean(document.querySelector('.v1-batch-target')?.getClientRects().length));await wait(()=>[...document.querySelectorAll('.v1-batch-target select option')].some(e=>e.textContent.includes('Production probe notebook')));await scan('batch-dialog');
    await navigate('/v1/learning?configure=1&mode=free','.v1-learning-config');await wait(()=>Boolean(document.querySelector('.v1-learning-start')&&!document.querySelector('.v1-learning-start').disabled));await click('.v1-learning-start');await wait(()=>location.pathname.includes('/v1/learning/session/')&&Boolean(document.querySelector('.v1-flashcard')));await scan('learning-session');
    await navigate('/v1/documents','.v1-page');await clickText('导入文档');await clickText('粘贴文本');await input('.v1-import-paste input','Production isolation probe');await input('.v1-import-paste textarea','A resilient team can mitigate risk and scrutinize evidence.');await clickText('加入批次');await clickText('导入 1 份');await wait(()=>[...document.querySelectorAll('.v1-doc-row')].some(e=>e.textContent.includes('Production isolation probe')));await sleep(2200);await evaluate(()=>[...document.querySelectorAll('.v1-doc-row')].find(e=>e.textContent.includes('Production isolation probe')).click());await wait(()=>location.pathname.endsWith('/reader')&&Boolean(document.querySelector('.v1-reader-toolbar')));await clickText('信息','.v1-reader-toolbar-right button');await wait(()=>Boolean(document.querySelector('.v1-reader-info')?.getClientRects().length));await scan('reader-info');
    const js=(await readdir('dist/assets')).filter(n=>n.endsWith('.js'));const markers=['__VM_V1_TEST__','useFixtureForTests','v1-user-fixture'];const hits=[];for(const f of js){const data=await readFile(join('dist/assets',f),'utf8');for(const m of markers)if(data.includes(m))hits.push(f+':'+m)}
    record('生产 JS 不含测试桥/自动 fixture 标记',js.length>0&&!hits.length,JSON.stringify({files:js.length,hits}));
    record('生产预览无运行时异常',errors.length===0,JSON.stringify(errors.slice(0,5)));
  }catch(e){let state=null;try{state=await evaluate(()=>({path:location.pathname,heading:document.querySelector('h1')?.innerText,visibleButtons:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.innerText.trim()).slice(0,35)}))}catch{}record('生产验收流程完整执行',false,String(e)+' '+JSON.stringify(state));try{await screenshot('failure')}catch{}}
  finally{await writeFile(join(evidence,'result.json'),JSON.stringify(results,null,2));ws.close()}
  const failed=results.filter(r=>!r.pass);console.log(`生产隔离：总计 ${results.length} 项，通过 ${results.length-failed.length} 项，失败 ${failed.length} 项`);process.exitCode=failed.length?1:0;
}
await run()
