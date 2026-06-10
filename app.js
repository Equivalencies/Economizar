const SUPA_URL = 'https://bnlqoxggdziohbikqcgt.supabase.co';
const SUPA_KEY = 'sb_publishable_bkiGxBLN8cUNf8ghb623iw_wRCXB5m-';
const sb = supabase.createClient(SUPA_URL, SUPA_KEY);

const TODAY = new Date().toISOString().slice(0, 10);
const CATS_OUT = ['🍔 Alimentação','🚗 Transporte','🏠 Moradia','💊 Saúde','🎮 Lazer','📚 Educação','👕 Roupas','💡 Contas','💳 Outros'];
const CATS_IN  = ['💼 Salário','💰 Freelance','📈 Investimentos','🎁 Presente','🏦 Outros'];

let USER = null;
let D = { todos:[], habits:[], notes:[], transactions:[], goals:[] };
let UI = { finType:'out', finCat:CATS_OUT[0], finFilter:'all', authMode:'login', csvRows:[], csvBank:'' };

// UTILS
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function fmtBRL(v){return'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function fmtDate(d){return new Date(d+'T00:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});}
function streak(days){
  if(!days||!days.length)return 0;
  const s=[...days].sort().reverse();let k=0,cur=new Date(TODAY);
  for(let d of s){const dd=new Date(d+'T00:00:00');const df=Math.round((cur-dd)/86400000);
    if(df===0||df===1){k++;cur=new Date(dd-86400000);}else break;}return k;
}

// THEME
function applyTheme(t){
  document.body.classList.toggle('light',t==='light');
  const btn=document.getElementById('theme-btn');
  if(btn)btn.textContent=t==='light'?'🌙':'☀️';
}
function toggleTheme(){
  const t=document.body.classList.contains('light')?'dark':'light';
  localStorage.setItem('theme',t);applyTheme(t);
}
applyTheme(localStorage.getItem('theme')||'dark');

// AUTH
function switchTab(mode){
  UI.authMode=mode;
  document.querySelectorAll('.auth-tab').forEach((b,i)=>b.classList.toggle('active',(i===0&&mode==='login')||(i===1&&mode==='signup')));
  document.getElementById('auth-btn').textContent=mode==='login'?'Entrar':'Cadastrar';
  document.getElementById('auth-err').textContent='';
}
async function doAuth(){
  const email=document.getElementById('auth-email').value.trim();
  const pass=document.getElementById('auth-pass').value;
  const errEl=document.getElementById('auth-err');
  errEl.textContent='';errEl.style.color='#f87171';
  if(!email||!pass){errEl.textContent='Preencha e-mail e senha.';return;}
  document.getElementById('auth-btn').textContent='Aguarde...';
  let res;
  if(UI.authMode==='login'){res=await sb.auth.signInWithPassword({email,password:pass});}
  else{res=await sb.auth.signUp({email,password:pass});}
  document.getElementById('auth-btn').textContent=UI.authMode==='login'?'Entrar':'Cadastrar';
  if(res.error){errEl.textContent=res.error.message;return;}
  if(UI.authMode==='signup'&&!res.data.session){
    errEl.style.color='#4ade80';
    errEl.textContent='Cadastro feito! Confirme seu e-mail e depois entre.';return;
  }
  await initApp(res.data.user||res.data.session?.user);
}
async function logout(){
  await sb.auth.signOut();
  USER=null;D={todos:[],habits:[],notes:[],transactions:[],goals:[]};
  document.getElementById('app-screen').style.display='none';
  document.getElementById('auth-screen').style.display='flex';
}
async function initApp(user){
  USER=user;
  document.getElementById('auth-screen').style.display='none';
  document.getElementById('app-screen').style.display='block';
  document.getElementById('user-email').textContent=user.email;
  await loadAll();renderAll();
}

// LOAD
async function loadAll(){
  const uid=USER.id;
  const [t,h,n,tx,g]=await Promise.all([
    sb.from('todos').select('*').eq('user_id',uid).order('created_at',{ascending:true}),
    sb.from('habits').select('*').eq('user_id',uid),
    sb.from('notes').select('*').eq('user_id',uid).order('date',{ascending:false}),
    sb.from('transactions').select('*').eq('user_id',uid).order('date',{ascending:false}),
    sb.from('goals').select('*').eq('user_id',uid).order('created_at',{ascending:true})
  ]);
  D.todos=t.data||[];D.habits=h.data||[];D.notes=n.data||[];
  D.transactions=tx.data||[];D.goals=g.data||[];
}

function showTab(id,btn){
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('show'));
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById('tab-'+id).classList.add('show');
  btn.classList.add('active');
}
function renderAll(){renderOverview();renderTodos();renderHabits();renderNotes();renderFinance();renderGoals();}

// PDF EXPORT
function exportPDF(){
  const today=new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
  const inc=D.transactions.filter(t=>t.type==='in').reduce((a,t)=>a+Number(t.amount),0);
  const exp=D.transactions.filter(t=>t.type==='out').reduce((a,t)=>a+Number(t.amount),0);
  const bal=inc-exp;
  const catMap={};D.transactions.filter(t=>t.type==='out').forEach(t=>{catMap[t.category]=(catMap[t.category]||0)+Number(t.amount);});
  const catTotals=Object.entries(catMap).sort((a,b)=>b[1]-a[1]);
  const html=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/>
  <style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,sans-serif;color:#111;padding:2.5rem;font-size:14px;}
  h1{font-size:22px;font-weight:700;margin-bottom:.25rem;}.date{font-size:13px;color:#888;margin-bottom:2rem;}
  h2{font-size:15px;font-weight:600;margin:1.75rem 0 .75rem;padding-bottom:.4rem;border-bottom:1px solid #e0e0e0;}
  .metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:1rem;}
  .metric{background:#f5f5f5;border-radius:8px;padding:.75rem 1rem;}.ml{font-size:11px;color:#888;margin-bottom:3px;}.mv{font-size:18px;font-weight:600;}
  .inc{color:#16a34a;}.exp{color:#dc2626;}
  table{width:100%;border-collapse:collapse;font-size:13px;}th{text-align:left;padding:6px 10px;background:#f5f5f5;font-weight:500;color:#555;}td{padding:6px 10px;border-bottom:1px solid #f0f0f0;}
  .done{text-decoration:line-through;color:#aaa;}.badge{display:inline-block;font-size:11px;padding:2px 8px;border-radius:4px;}
  .badge.g{background:#dcfce7;color:#16a34a;}.badge.r{background:#fee2e2;color:#dc2626;}
  .note-box{background:#f9f9f9;border-radius:6px;padding:.6rem .8rem;margin-bottom:6px;font-size:13px;line-height:1.5;}
  .note-date{font-size:11px;color:#aaa;margin-top:3px;}.footer{margin-top:3rem;font-size:11px;color:#aaa;text-align:center;}</style></head><body>
  <h1>📊 Dashboard Pessoal</h1><div class="date">Relatório gerado em ${today}</div>
  <h2>💰 Resumo Financeiro</h2>
  <div class="metrics"><div class="metric"><div class="ml">Receitas</div><div class="mv inc">${fmtBRL(inc)}</div></div><div class="metric"><div class="ml">Despesas</div><div class="mv exp">${fmtBRL(exp)}</div></div><div class="metric"><div class="ml">Saldo</div><div class="mv" style="color:${bal>=0?'#16a34a':'#dc2626'}">${fmtBRL(bal)}</div></div></div>
  ${catTotals.length?`<table><thead><tr><th>Categoria</th><th>Total</th></tr></thead><tbody>${catTotals.map(([cat,val])=>`<tr><td>${cat}</td><td>${fmtBRL(val)}</td></tr>`).join('')}</tbody></table>`:''}
  <h2>✅ Tarefas</h2>${D.todos.length?`<table><thead><tr><th>Tarefa</th><th>Status</th></tr></thead><tbody>${D.todos.map(t=>`<tr><td class="${t.done?'done':''}">${t.text}</td><td><span class="badge ${t.done?'g':'r'}">${t.done?'Concluída':'Pendente'}</span></td></tr>`).join('')}</tbody></table>`:'<p style="color:#aaa;font-size:13px">Nenhuma tarefa.</p>'}
  <h2>🔥 Hábitos</h2>${D.habits.length?`<table><thead><tr><th>Hábito</th><th>Hoje</th><th>Sequência</th></tr></thead><tbody>${D.habits.map(h=>{const d=h.days&&h.days.includes(TODAY);const s=streak(h.days||[]);return`<tr><td>${h.name}</td><td><span class="badge ${d?'g':'r'}">${d?'Feito':'Pendente'}</span></td><td>${s>0?'🔥 '+s+' dia'+(s>1?'s':''):'-'}</td></tr>`;}).join('')}</tbody></table>`:'<p style="color:#aaa;font-size:13px">Nenhum hábito.</p>'}
  <h2>📝 Notas</h2>${D.notes.length?D.notes.map(n=>`<div class="note-box">${n.text}<div class="note-date">${fmtDate(n.date)}</div></div>`).join(''):'<p style="color:#aaa;font-size:13px">Nenhuma nota.</p>'}
  <div class="footer">Dashboard Pessoal · ${today}</div>
  <script>window.onload=()=>{window.print();}<\/script></body></html>`;
  const win=window.open('','_blank');win.document.write(html);win.document.close();
}

// OVERVIEW
function renderOverview(){
  const el=document.getElementById('tab-overview');
  const tdone=D.todos.filter(t=>t.done).length,ttotal=D.todos.length;
  const hdone=D.habits.filter(h=>h.days&&h.days.includes(TODAY)).length,htotal=D.habits.length;
  const inc=D.transactions.filter(t=>t.type==='in').reduce((a,t)=>a+Number(t.amount),0);
  const exp=D.transactions.filter(t=>t.type==='out').reduce((a,t)=>a+Number(t.amount),0);
  const bal=inc-exp;
  const balColor=bal>=0?'#4ade80':'#f87171';
  const pending=D.todos.filter(t=>!t.done).slice(0,3);
  const recentTx=D.transactions.slice(0,3);
  el.innerHTML=`
    <div class="card">
      <div class="ch"><span class="ct">Bom dia 👋</span><span class="cs">${new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})}</span><button class="btn" onclick="exportPDF()">📄 PDF</button></div>
      <div class="ov-grid">
        <div class="ov-card"><div class="ov-title">Tarefas</div><div class="ov-val">${tdone}<span style="font-size:14px;color:#888">/${ttotal}</span></div><div class="ov-sub">concluídas</div></div>
        <div class="ov-card"><div class="ov-title">Hábitos hoje</div><div class="ov-val">${hdone}<span style="font-size:14px;color:#888">/${htotal}</span></div><div class="ov-sub">feitos</div></div>
        <div class="ov-card"><div class="ov-title">Receitas</div><div class="ov-val" style="font-size:15px;color:#4ade80">${fmtBRL(inc)}</div></div>
        <div class="ov-card"><div class="ov-title">Saldo</div><div class="ov-val" style="font-size:15px;color:${balColor}">${fmtBRL(bal)}</div></div>
      </div>
    </div>
    ${pending.length?`<div class="card"><div class="ch"><span class="ct">Tarefas pendentes</span></div><div class="tlist">${pending.map(t=>`<div class="ti"><span class="td">${esc(t.text)}</span></div>`).join('')}</div></div>`:''}
    ${recentTx.length?`<div class="card"><div class="ch"><span class="ct">Últimos lançamentos</span></div><div class="txlist">${recentTx.map(t=>`<div class="txi"><span class="txic">${esc((t.category||'💳').split(' ')[0])}</span><div class="txin"><div class="txd">${esc(t.description)}</div><div class="txm">${esc((t.category||'').split(' ').slice(1).join(' '))} · ${fmtDate(t.date)}</div></div><span class="txa ${t.type==='in'?'txin2':'txout'}">${t.type==='in'?'+':'-'}${fmtBRL(t.amount)}</span></div>`).join('')}</div></div>`:''}
  `;
}

// TODOS
function renderTodos(){
  const el=document.getElementById('tab-todos');
  const done=D.todos.filter(t=>t.done).length;
  el.innerHTML=`<div class="card"><div class="ch"><span class="ct">Tarefas</span><span class="cs">${done}/${D.todos.length} concluídas</span></div>
    <div class="ri"><input type="text" id="ti" placeholder="Nova tarefa..." maxlength="120"/><button class="btn" onclick="addTodo()">Adicionar</button></div>
    <div class="tlist">${D.todos.length?D.todos.map(t=>`<div class="ti ${t.done?'done':''}">
      <input type="checkbox" class="tck" ${t.done?'checked':''} onchange="toggleTodo('${t.id}',${t.done})"/>
      <span class="td">${esc(t.text)}</span>
      <button class="xbtn" onclick="delTodo('${t.id}')">&#215;</button>
    </div>`).join(''):'<p class="empty">Nenhuma tarefa ainda.</p>'}</div>
  </div>`;
  document.getElementById('ti')?.addEventListener('keydown',e=>{if(e.key==='Enter')addTodo();});
}
async function addTodo(){
  const v=(document.getElementById('ti')?.value||'').trim();if(!v)return;
  const {data}=await sb.from('todos').insert({user_id:USER.id,text:v,done:false}).select().single();
  if(data){D.todos.push(data);renderTodos();renderOverview();}
}
async function toggleTodo(id,done){
  await sb.from('todos').update({done:!done}).eq('id',id);
  const t=D.todos.find(x=>x.id===id);if(t)t.done=!done;
  renderTodos();renderOverview();
}
async function delTodo(id){
  await sb.from('todos').delete().eq('id',id);
  D.todos=D.todos.filter(x=>x.id!==id);renderTodos();renderOverview();
}

// NOTIFICATIONS
function notifStatus(){if(!('Notification' in window))return'unsupported';return Notification.permission;}
async function requestNotifPermission(){
  const perm=await Notification.requestPermission();
  renderHabits();if(perm==='granted')scheduleHabitNotif();
}
function scheduleHabitNotif(){
  const time=localStorage.getItem('notif_time')||'09:00';
  const [h,m]=time.split(':').map(Number);
  const now=new Date();let next=new Date();
  next.setHours(h,m,0,0);if(next<=now)next.setDate(next.getDate()+1);
  clearTimeout(window._notifTimer);
  window._notifTimer=setTimeout(()=>{
    const pending=D.habits.filter(h=>!h.days||!h.days.includes(TODAY));
    if(pending.length>0)new Notification('🔥 Lembrete de Hábitos',{body:`Você ainda tem ${pending.length} hábito${pending.length>1?'s':''} para fazer hoje!\n${pending.map(h=>h.name).join(', ')}`,icon:'icon.png'});
    scheduleHabitNotif();
  },next-now);
}
function saveNotifTime(val){localStorage.setItem('notif_time',val);if(notifStatus()==='granted')scheduleHabitNotif();}

// HABITS
function renderHabits(){
  const el=document.getElementById('tab-habits');
  const done=D.habits.filter(h=>h.days&&h.days.includes(TODAY)).length;
  const status=notifStatus();
  const savedTime=localStorage.getItem('notif_time')||'09:00';
  const notifBlock=status==='unsupported'?'':status==='granted'
    ?`<div style="display:flex;align-items:center;gap:10px;margin-bottom:.75rem;padding:8px 10px;border-radius:8px;background:#1e1e1e;border:1px solid #2a2a2a;flex-wrap:wrap;">
        <span style="font-size:13px;color:#4ade80">🔔 Notificações ativas</span>
        <input type="time" id="notif-time" value="${savedTime}" style="margin-left:auto;width:auto;padding:4px 8px;" onchange="saveNotifTime(this.value)"/>
        <span style="font-size:12px;color:#666">Lembrete diário</span></div>`
    :`<div style="margin-bottom:.75rem;"><button class="btn btn-full" onclick="requestNotifPermission()">🔔 Ativar notificações de hábitos</button></div>`;
  el.innerHTML=`<div class="card"><div class="ch"><span class="ct">Hábitos de hoje</span><span class="cs">${done}/${D.habits.length} feitos</span></div>
    ${notifBlock}
    <div class="ri"><input type="text" id="hi" placeholder="Novo hábito..." maxlength="80"/><button class="btn" onclick="addHabit()">Adicionar</button></div>
    <div class="hlist">${D.habits.length?D.habits.map(h=>{const d=h.days&&h.days.includes(TODAY);const s=streak(h.days||[]);return`<div class="hi">
      <button class="htog" onclick="toggleHabit('${h.id}')">${d?'✅':'⬜'}</button>
      <span class="hn">${esc(h.name)}</span>
      <span class="hstr">${s>0?'🔥 '+s+' dia'+(s>1?'s':''):''}</span>
      <button class="xbtn" onclick="delHabit('${h.id}')">&#215;</button>
    </div>`;}).join(''):'<p class="empty">Nenhum hábito ainda.</p>'}</div>
  </div>`;
  document.getElementById('hi')?.addEventListener('keydown',e=>{if(e.key==='Enter')addHabit();});
}
async function addHabit(){
  const v=(document.getElementById('hi')?.value||'').trim();if(!v)return;
  const {data}=await sb.from('habits').insert({user_id:USER.id,name:v,days:[]}).select().single();
  if(data){D.habits.push(data);renderHabits();renderOverview();}
}
async function toggleHabit(id){
  const h=D.habits.find(x=>x.id===id);if(!h)return;
  const days=h.days||[];const idx=days.indexOf(TODAY);
  if(idx===-1)days.push(TODAY);else days.splice(idx,1);
  await sb.from('habits').update({days}).eq('id',id);
  h.days=days;renderHabits();renderOverview();
}
async function delHabit(id){
  await sb.from('habits').delete().eq('id',id);
  D.habits=D.habits.filter(x=>x.id!==id);renderHabits();renderOverview();
}

// NOTES
function renderNotes(){
  const el=document.getElementById('tab-notes');
  el.innerHTML=`<div class="card"><div class="ch"><span class="ct">Notas</span><span class="cs">${D.notes.length} nota${D.notes.length!==1?'s':''}</span></div>
    <textarea class="ntarea" id="ni" placeholder="Escreva uma nota..."></textarea>
    <button class="btn btn-full" onclick="addNote()">Salvar nota</button>
    <div style="margin-top:.75rem" class="nlist">${D.notes.length?D.notes.map(n=>`<div class="nc"><div class="ntop"><span class="ntxt">${esc(n.text)}</span><button class="xbtn" onclick="delNote('${n.id}')">&#215;</button></div><div class="ndate">${fmtDate(n.date)}</div></div>`).join(''):'<p class="empty">Nenhuma nota ainda.</p>'}</div>
  </div>`;
}
async function addNote(){
  const v=(document.getElementById('ni')?.value||'').trim();if(!v)return;
  const {data}=await sb.from('notes').insert({user_id:USER.id,text:v,date:TODAY}).select().single();
  if(data){D.notes.unshift(data);renderNotes();renderOverview();}
}
async function delNote(id){
  await sb.from('notes').delete().eq('id',id);
  D.notes=D.notes.filter(x=>x.id!==id);renderNotes();renderOverview();
}

// CSV IMPORT
function parseCSV(text){
  const lines=text.trim().split('\n');
  const rows=[];
  for(let i=1;i<lines.length;i++){
    const cols=lines[i].split(',').map(c=>c.trim().replace(/^"|"$/g,''));
    if(cols.length<2)continue;
    rows.push(cols);
  }
  return rows;
}
function detectBank(text){
  const t=text.toLowerCase();
  if(t.includes('nubank'))return'nubank';
  if(t.includes('inter'))return'inter';
  if(t.includes('itau')||t.includes('itaú'))return'itau';
  if(t.includes('bradesco'))return'bradesco';
  if(t.includes('c6'))return'c6';
  return'generic';
}
function parseRow(cols,bank){
  let date='',desc='',amount=0,type='out';
  try{
    if(bank==='nubank'){
      // date, category, title, amount
      date=cols[0]?.split('/').reverse().join('-')||TODAY;
      desc=cols[2]||cols[1]||'Transação';
      amount=Math.abs(parseFloat((cols[3]||'0').replace(',','.')));
      type=parseFloat((cols[3]||'0').replace(',','.'))<0?'out':'in';
    } else if(bank==='inter'){
      // date, desc, amount, type
      date=cols[0]?.split('/').reverse().join('-')||TODAY;
      desc=cols[1]||'Transação';
      amount=Math.abs(parseFloat((cols[2]||'0').replace(',','.')));
      type=(cols[3]||'').toLowerCase().includes('créd')?'in':'out';
    } else {
      // generic: try first col as date, second as desc, third as amount
      date=cols[0]?.split('/').reverse().join('-')||TODAY;
      desc=cols[1]||'Transação';
      const raw=parseFloat((cols[2]||'0').replace(',','.'));
      amount=Math.abs(raw);
      type=raw>=0?'in':'out';
    }
    // validate date
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))date=TODAY;
  }catch(e){date=TODAY;desc='Transação';amount=0;type='out';}
  return{date,desc,amount,type};
}
function handleCSVFile(file){
  if(!file)return;
  const reader=new FileReader();
  reader.onload=e=>{
    const text=e.target.result;
    const bank=detectBank(text);
    UI.csvBank=bank;
    const rows=parseCSV(text);
    UI.csvRows=rows.map(r=>parseRow(r,bank)).filter(r=>r.amount>0);
    renderFinance();
  };
  reader.readAsText(file,'UTF-8');
}
async function importCSV(){
  if(!UI.csvRows.length)return;
  const inserts=UI.csvRows.map(r=>({
    user_id:USER.id,
    description:r.desc,
    amount:r.amount,
    category:r.type==='in'?'🏦 Outros':'💳 Outros',
    type:r.type,
    date:r.date
  }));
  const {data}=await sb.from('transactions').insert(inserts).select();
  if(data){
    D.transactions=[...data,...D.transactions].sort((a,b)=>b.date.localeCompare(a.date));
    UI.csvRows=[];UI.csvBank='';
    renderFinance();renderOverview();
    alert(`✅ ${data.length} transações importadas com sucesso!`);
  }
}

// FINANCE
function renderFinance(){
  const el=document.getElementById('tab-finance');
  const inc=D.transactions.filter(t=>t.type==='in').reduce((a,t)=>a+Number(t.amount),0);
  const exp=D.transactions.filter(t=>t.type==='out').reduce((a,t)=>a+Number(t.amount),0);
  const bal=inc-exp;
  const balColor=bal>=0?'#4ade80':'#f87171';
  const catMap={};D.transactions.filter(t=>t.type==='out').forEach(t=>{catMap[t.category]=(catMap[t.category]||0)+Number(t.amount);});
  const catTotals=Object.entries(catMap).sort((a,b)=>b[1]-a[1]);
  const maxCat=catTotals.length?catTotals[0][1]:1;
  const filtered=UI.finFilter==='all'?D.transactions:D.transactions.filter(t=>t.type===UI.finFilter);
  const cats=UI.finType==='out'?CATS_OUT:CATS_IN;

  const csvPreview=UI.csvRows.length?`
    <div class="card">
      <div class="ch"><span class="ct">📂 Preview do CSV</span><span class="cs">${UI.csvBank.toUpperCase()} · ${UI.csvRows.length} transações</span></div>
      <div class="csv-preview">${UI.csvRows.slice(0,8).map(r=>`
        <div class="csv-row">
          <span style="font-size:11px;color:#666;flex-shrink:0">${fmtDate(r.date)}</span>
          <span class="csv-row-desc">${esc(r.desc)}</span>
          <span class="csv-row-val" style="color:${r.type==='in'?'#4ade80':'#f87171'}">${r.type==='in'?'+':'-'}${fmtBRL(r.amount)}</span>
        </div>`).join('')}
        ${UI.csvRows.length>8?`<p style="font-size:12px;color:#666;text-align:center;padding:.5rem">+ ${UI.csvRows.length-8} mais...</p>`:''}
      </div>
      <button class="btn btn-full" style="border-color:#4ade80;color:#4ade80" onclick="importCSV()">✅ Importar ${UI.csvRows.length} transações</button>
      <button class="btn btn-full" style="margin-top:4px" onclick="UI.csvRows=[];UI.csvBank='';renderFinance()">Cancelar</button>
    </div>`:''

  el.innerHTML=`
    <div class="card">
      <div class="ch"><span class="ct">Resumo financeiro</span><span class="cs">${new Date().toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</span></div>
      <div class="metrics">
        <div class="metric"><div class="ml">Receitas</div><div class="mv inc">${fmtBRL(inc)}</div></div>
        <div class="metric"><div class="ml">Despesas</div><div class="mv exp">${fmtBRL(exp)}</div></div>
        <div class="metric"><div class="ml">Saldo</div><div class="mv" style="color:${balColor}">${fmtBRL(bal)}</div></div>
      </div>
      ${catTotals.length?`<div class="cs" style="margin-bottom:8px">Gastos por categoria</div><div class="bar-wrap">${catTotals.slice(0,5).map(([cat,val])=>`<div class="bar-row"><span class="bar-lbl">${esc(cat)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(val/maxCat*100)}%"></div></div><span class="bar-val">${fmtBRL(val)}</span></div>`).join('')}</div>`:''}
    </div>
    <div class="card">
      <div class="ch"><span class="ct">Importar extrato</span><span class="cs">CSV do banco</span></div>
      <div class="csv-drop" id="csv-drop" onclick="document.getElementById('csv-input').click()" ondragover="event.preventDefault()" ondrop="event.preventDefault();handleCSVFile(event.dataTransfer.files[0])">
        <span style="font-size:28px">📂</span>
        <p>Clique ou arraste o CSV do seu banco aqui</p>
        <p style="font-size:11px;margin-top:4px">Suporte: Nubank, Inter, Itaú, Bradesco, C6 e genérico</p>
      </div>
      <input type="file" id="csv-input" accept=".csv" style="display:none" onchange="handleCSVFile(this.files[0])"/>
    </div>
    ${csvPreview}
    <div class="card">
      <div class="ch"><span class="ct">Nova transação</span>
        <div class="ttog">
          <button class="tbtn ${UI.finType==='out'?'ao':''}" onclick="setFType('out')">Despesa</button>
          <button class="tbtn ${UI.finType==='in'?'ai':''}" onclick="setFType('in')">Receita</button>
        </div>
      </div>
      <div class="f3">
        <input type="text" id="fdesc" placeholder="Descrição..." maxlength="60"/>
        <input type="number" id="famt" placeholder="Valor (R$)" min="0" step="0.01"/>
        <select id="fcat">${cats.map(c=>`<option value="${esc(c)}" ${UI.finCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
      </div>
      <button class="btn btn-full" onclick="addTx()">Adicionar transação</button>
    </div>
    <div class="card">
      <div class="ch"><span class="ct">Lançamentos</span>
        <div class="ttog">
          <button class="tbtn ${UI.finFilter==='all'?'aa':''}" onclick="setFFilter('all')">Todos</button>
          <button class="tbtn ${UI.finFilter==='in'?'ai':''}" onclick="setFFilter('in')">Receitas</button>
          <button class="tbtn ${UI.finFilter==='out'?'ao':''}" onclick="setFFilter('out')">Despesas</button>
        </div>
      </div>
      <div class="txlist">${filtered.length?filtered.map(t=>`<div class="txi">
        <span class="txic">${esc((t.category||'💳').split(' ')[0])}</span>
        <div class="txin"><div class="txd">${esc(t.description)}</div><div class="txm">${esc((t.category||'').split(' ').slice(1).join(' '))} · ${fmtDate(t.date)}</div></div>
        <span class="txa ${t.type==='in'?'txin2':'txout'}">${t.type==='in'?'+':'-'}${fmtBRL(t.amount)}</span>
        <button class="xbtn" onclick="delTx('${t.id}')">&#215;</button>
      </div>`).join(''):'<p class="empty">Nenhum lançamento ainda.</p>'}</div>
    </div>`;
  document.getElementById('fdesc')?.addEventListener('keydown',e=>{if(e.key==='Enter')addTx();});
  document.getElementById('fcat')?.addEventListener('change',e=>{UI.finCat=e.target.value;});
}
function setFType(t){UI.finType=t;UI.finCat=t==='out'?CATS_OUT[0]:CATS_IN[0];renderFinance();}
function setFFilter(t){UI.finFilter=t;renderFinance();}
async function addTx(){
  const desc=(document.getElementById('fdesc')?.value||'').trim();
  const amt=parseFloat(document.getElementById('famt')?.value||'0');
  const cat=document.getElementById('fcat')?.value||UI.finCat;
  if(!desc||!amt||amt<=0)return;
  const {data}=await sb.from('transactions').insert({user_id:USER.id,description:desc,amount:amt,category:cat,type:UI.finType,date:TODAY}).select().single();
  if(data){D.transactions.unshift(data);renderFinance();renderOverview();}
}
async function delTx(id){
  await sb.from('transactions').delete().eq('id',id);
  D.transactions=D.transactions.filter(x=>x.id!==id);renderFinance();renderOverview();
}

// GOALS
function renderGoals(){
  const el=document.getElementById('tab-goals');
  const inc=D.transactions.filter(t=>t.type==='in').reduce((a,t)=>a+Number(t.amount),0);
  const exp=D.transactions.filter(t=>t.type==='out').reduce((a,t)=>a+Number(t.amount),0);
  const bal=inc-exp;
  el.innerHTML=`<div class="card">
    <div class="ch"><span class="ct">Metas Financeiras</span><span class="cs">Saldo: ${fmtBRL(bal)}</span></div>
    <div class="f3">
      <input type="text" id="gname" placeholder="Nome da meta..." maxlength="60"/>
      <input type="number" id="gtarget" placeholder="Valor alvo (R$)" min="0" step="0.01"/>
      <input type="date" id="gdeadline"/>
    </div>
    <button class="btn btn-full" onclick="addGoal()">Adicionar meta</button>
  </div>
  <div style="display:flex;flex-direction:column;gap:12px;">
    ${D.goals.length?D.goals.map(g=>{
      const pct=Math.min(100,Math.round((bal/Number(g.target))*100));
      const done=pct>=100;
      const color=done?'#4ade80':pct>=50?'#60a5fa':'#f87171';
      const deadline=g.deadline?new Date(g.deadline+'T00:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric'}):null;
      const remaining=Number(g.target)-bal;
      return`<div class="card">
        <div class="ch"><span class="ct">${done?'✅':'🎯'} ${esc(g.name)}</span><button class="xbtn" onclick="delGoal('${g.id}')" style="font-size:18px">&#215;</button></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:#888;margin-bottom:8px;flex-wrap:wrap;gap:4px;">
          <span>Meta: <strong style="color:#e8e8e8">${fmtBRL(g.target)}</strong></span>
          ${deadline?`<span>Prazo: <strong style="color:#e8e8e8">${deadline}</strong></span>`:''}
          <span>${done?'<span style="color:#4ade80">✓ Concluída!</span>':`Faltam: <strong style="color:#e8e8e8">${fmtBRL(remaining)}</strong>`}</span>
        </div>
        <div style="height:10px;background:#1e1e1e;border-radius:6px;overflow:hidden;margin-bottom:6px;">
          <div style="height:100%;width:${pct}%;background:${color};border-radius:6px;transition:width .4s;"></div>
        </div>
        <div style="font-size:12px;color:${color};text-align:right;">${pct}% atingido</div>
      </div>`;
    }).join(''):'<div class="card"><p class="empty">Nenhuma meta ainda.</p></div>'}
  </div>`;
}
async function addGoal(){
  const name=(document.getElementById('gname')?.value||'').trim();
  const target=parseFloat(document.getElementById('gtarget')?.value||'0');
  const deadline=document.getElementById('gdeadline')?.value||null;
  if(!name||!target||target<=0)return;
  const {data}=await sb.from('goals').insert({user_id:USER.id,name,target,deadline}).select().single();
  if(data){D.goals.push(data);renderGoals();}
}
async function delGoal(id){
  await sb.from('goals').delete().eq('id',id);
  D.goals=D.goals.filter(x=>x.id!==id);renderGoals();
}

// INIT
(async()=>{
  const {data:{session}}=await sb.auth.getSession();
  if(session?.user){
    await initApp(session.user);
    if(notifStatus()==='granted')scheduleHabitNotif();
  }
})();
