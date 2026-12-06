import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const URL='https://qztqcjgpczxpypfjvkfc.supabase.co';
const KEY='sb_publishable_Y8kxfB_b9_X5-D5IOmLG7w_aobU_-J3';
const db=createClient(URL,KEY);
const $=id=>document.getElementById(id);
const APP_VERSION='0.1.8';
if($('app-version'))$('app-version').textContent='v'+APP_VERSION;
const state={staff:null,attendance:null,youthToken:null,youth:null};
let editingDailyVerseId=null;
const esc=s=>String(s??'');
const msg=(id,text)=>{if($(id))$(id).textContent=text};
const fmt=v=>new Date(v).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function item(box,title,detail,actions=[]){const row=el('article','management-item'),info=el('div'),strong=el('strong','',title),p=el('p','',detail),right=el('div','session-actions');info.append(strong,p);actions.forEach(a=>right.append(a));row.append(info,right);box.append(row);return row}
function btn(label,fn,cls='secondary small-button'){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b}
function formatBirthday(value){
 if(!value)return '';
 const [y,m,d]=String(value).slice(0,10).split('-');
 return d+'/'+m+'/'+y;
}
function renderActivityChecks(container,selected=[]){
 container.replaceChildren();
 if(!state.activities?.length){container.textContent='Cadastre uma atividade para começar.';return}
 state.activities.forEach(activity=>{
  const label=el('label','activity-check');
  const input=el('input');input.type='checkbox';input.value=activity.id;input.checked=selected.includes(activity.id);
  const name=el('span','',activity.name);label.append(input,name);container.append(label);
 });
}
async function loadActivities(){
 const {data,error}=await db.from('church_activities').select('id,name,active,sort_order').eq('active',true).order('sort_order').order('name');
 if(error)throw error;
 state.activities=data||[];
}
async function saveParticipantActivities(participantId,container){
 const selected=[...container.querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.value);
 const {error:delError}=await db.from('participant_activities').delete().eq('participant_id',participantId);
 if(delError)throw delError;
 if(selected.length){
  const {error}=await db.from('participant_activities').insert(selected.map(activity_id=>({participant_id:participantId,activity_id})));
  if(error)throw error;
 }
}
async function addChurchActivity(){
 const input=$('new-activity-name'),name=input.value.trim();
 if(!name)return;
 const {error}=await db.from('church_activities').insert({name,sort_order:(state.activities?.length||0)+10});
 if(error){alert(error.message);return}
 input.value='';await loadActivities();msg('participant-message','Atividade adicionada. Agora ela pode ser selecionada no perfil de cada participante.');
}
$('add-activity').addEventListener('click',addChurchActivity);
$('new-activity-name').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addChurchActivity()}});
async function currentUser(){const {data:{user},error}=await db.auth.getUser();if(error||!user)throw new Error('Sua sessão expirou. Entre novamente.');return user}
async function showAdmin(user){
 const {data:staff,error}=await db.from('staff_members').select('role,active').eq('user_id',user.id).maybeSingle();
 if(error||!staff?.active){await db.auth.signOut();throw new Error('Usuário sem permissão ativa na liderança.')}
 state.staff=staff;$('login-view').hidden=true;$('youth-view').hidden=true;$('dashboard-view').hidden=false;
 $('staff-name').textContent=user.user_metadata?.display_name||user.email?.split('@')[0]||'liderança';
 await showSection('overview');
}
async function count(table){const {count,error}=await db.from(table).select('id',{count:'exact',head:true});if(error)throw error;return count||0}
async function dashboard(){
 try{
 const [p,ch,yo,s]=await Promise.all([
 db.from('participants').select('id',{count:'exact',head:true}).eq('active',true),
 db.from('participants').select('id',{count:'exact',head:true}).eq('active',true).eq('participant_type','child'),
 db.from('participants').select('id',{count:'exact',head:true}).eq('active',true).eq('participant_type','youth'),
 db.from('study_sessions').select('id',{count:'exact',head:true}).eq('status','scheduled').gte('starts_at',new Date().toISOString())
 ]);
 if(p.error||ch.error||yo.error||s.error)throw p.error||ch.error||yo.error||s.error;
 $('count-participants').textContent=p.count??0;$('count-children').textContent=ch.count??0;$('count-youth').textContent=yo.count??0;$('count-sessions').textContent=s.count??0;
 const {data,error}=await db.from('announcements').select('id,title,body,priority,created_at,media_url,media_type').eq('published',true).order('created_at',{ascending:false}).limit(5);if(error)throw error;
 const box=$('overview-announcements');box.replaceChildren();if(!data.length)box.textContent='Nenhum aviso publicado.';
 data.forEach(a=>{const n=el('article',a.media_url?'announcement announcement-visual':'announcement'),t=el('strong','',a.title),p=el('p','',a.body),sm=el('small','',(a.priority==='urgent'?'URGENTE':a.priority==='important'?'IMPORTANTE':'AVISO')+' • '+new Date(a.created_at).toLocaleDateString('pt-BR'));if(a.media_url){const m=a.media_type==='video'?el('video','announcement-media'):el('img','announcement-media');m.src=a.media_url;if(a.media_type==='video'){m.controls=true;m.preload='metadata'}else m.alt=a.title;const o=el('div','announcement-overlay');o.append(t,p,sm);n.append(m,o)}else n.append(t,p,sm);box.append(n)});
 }catch(e){console.error(e)}
}
async function showSection(name){
 document.querySelectorAll('.admin-section').forEach(s=>s.hidden=s.id!==name+'-section');
 document.querySelectorAll('.nav-tab[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 if(name==='overview')await dashboard();
 if(name==='participants'){await Promise.all([loadGroups(),loadActivities()]);await loadParticipants()}
 if(name==='communication'){await loadGroups();await Promise.all([loadSessions(),loadAttendanceHistory(),loadTargets(),loadAnnouncements()])}
 if(name==='spiritual'){showGrowthTab('library');await loadSpiritual()}
 if(name==='contacts')await loadContacts();
}
async function loadGroups(){
 const {data,error}=await db.from('groups').select('id,name,description,active').eq('active',true).order('name');if(error)throw error;
 for(const id of ['participant-group','session-group']){const s=$(id);if(!s)continue;const first=id==='session-group'?'Selecione um grupo':'Sem grupo';s.replaceChildren(new Option(first,''));data.forEach(g=>s.add(new Option(g.name,g.id)))}
 const box=$('groups-list');if(!box)return;box.replaceChildren();if(!data.length)box.textContent='Nenhum grupo cadastrado.';
 data.forEach(g=>item(box,g.name,g.description||'Sem descrição',[btn('Desativar',async()=>{if(!confirm('Desativar este grupo?'))return;const {error}=await db.from('groups').update({active:false}).eq('id',g.id);if(error)return alert(error.message);await loadGroups();await dashboard()})]));
}
async function loadParticipants(){
 const {data,error}=await db.from('participants').select('id,display_name,guardian_name,guardian_contact,active,participant_type,auth_user_id,birth_date,notifications_enabled').eq('active',true).order('display_name').limit(500);if(error)throw error;
 const ids=data.map(p=>p.id);
 const [{data:links,error:le},{data:groups,error:ge},{data:codes,error:ce},{data:activityLinks,error:ae}] = await Promise.all([
  db.from('participant_groups').select('participant_id,group_id'),
  db.from('groups').select('id,name').eq('active',true),
  ids.length?db.from('participant_access_codes').select('participant_id,active').in('participant_id',ids).eq('active',true):Promise.resolve({data:[],error:null}),
  ids.length?db.from('participant_activities').select('participant_id,activity_id').in('participant_id',ids):Promise.resolve({data:[],error:null})
 ]);
 if(le||ge||ce||ae)throw le||ge||ce||ae;
 const names=new Map(groups.map(g=>[g.id,g.name]));
 const codeIds=new Set((codes||[]).map(x=>x.participant_id));
 const activityNames=new Map((state.activities||[]).map(x=>[x.id,x.name]));
 const box=$('participants-list');box.replaceChildren();
 if(!data.length){box.textContent='Nenhuma pessoa cadastrada ainda.';return}
 data.forEach(p=>{
  const gs=links.filter(x=>x.participant_id===p.id).map(x=>names.get(x.group_id)).filter(Boolean).join(', ')||'Sem grupo';
  const assigned=(activityLinks||[]).filter(x=>x.participant_id===p.id).map(x=>x.activity_id);
  const acts=assigned.map(id=>activityNames.get(id)).filter(Boolean);
  const category=p.participant_type==='child'?'Criança':p.participant_type==='youth'?'Jovem':'Sem classificação';
  const access=codeIds.has(p.id)?'Com acesso ao app':'Sem acesso ao app';
  const meta=[category,gs,acts.length?'Atividades: '+acts.join(', '):'Sem atividades',access,p.guardian_name?'Responsável: '+p.guardian_name:'',p.birth_date?'Aniversário: '+formatBirthday(p.birth_date):''].filter(Boolean).join(' · ');
  const actions=[];
  const notifyLabel=el('label','participant-notify-control');
  const notify=el('input');notify.type='checkbox';notify.checked=p.notifications_enabled!==false;
  notify.setAttribute('aria-label','Receber avisos para '+p.display_name);
  notify.addEventListener('change',async()=>{
   notify.disabled=true;
   const {error}=await db.from('participants').update({notifications_enabled:notify.checked}).eq('id',p.id);
   notify.disabled=false;
   if(error){notify.checked=!notify.checked;alert('Não foi possível salvar a preferência: '+error.message)}
  });
  notifyLabel.append(notify,el('span','',notify.checked?'Avisos ativados':'Avisos desativados'));
  notify.addEventListener('change',()=>{notifyLabel.querySelector('span').textContent=notify.checked?'Avisos ativados':'Avisos desativados'});
  const activityPanel=el('div','participant-inline-panel');activityPanel.hidden=true;
  const activityChecks=el('div','activity-check-grid');renderActivityChecks(activityChecks,assigned);
  const saveActivities=btn('Salvar atividades',async()=>{
   saveActivities.disabled=true;
   try{await saveParticipantActivities(p.id,activityChecks);await loadParticipants()}
   catch(e){alert('Não foi possível salvar as atividades: '+e.message);saveActivities.disabled=false}
  },'primary small-button');
  activityPanel.append(el('strong','','Perfil • atividades e equipes'),el('p','helper-note','Marque tudo o que essa pessoa faz na igreja. Você pode voltar aqui e alterar quando quiser.'),activityChecks,saveActivities);
  const codePanel=el('div','participant-code-inline');codePanel.hidden=true;
  const codeValue=el('strong','participant-code-value','');
  const codeText=el('span','muted','Código de acesso: ');
  codeText.append(codeValue);
  const birthday=el('span','participant-birthday',p.birth_date?'Aniversário: '+formatBirthday(p.birth_date):'');
  codePanel.append(codeText);
  if(p.birth_date)codePanel.append(birthday);
  const copy=btn('Copiar código',()=>navigator.clipboard.writeText(codeValue.textContent).then(()=>msg('participant-message','Código copiado.')).catch(()=>alert('Não foi possível copiar automaticamente.')),'secondary small-button');
  codePanel.append(copy);
  actions.push(
   btn('Editar nome',async()=>{
    const name=prompt('Nome completo:',p.display_name);if(name===null)return;
    const clean=name.trim();if(!clean){alert('O nome não pode ficar vazio.');return}
    const {error}=await db.from('participants').update({display_name:clean}).eq('id',p.id);
    if(error){alert('Não foi possível atualizar o nome: '+error.message);return}
    await loadParticipants();
   }),
   btn('Aniversário',async()=>{
    const date=prompt('Data de nascimento (AAAA-MM-DD). Deixe vazio para apagar:',p.birth_date||'');if(date===null)return;
    const clean=date.trim();
    if(clean&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(clean)){alert('Use o formato AAAA-MM-DD.');return}
    const {error}=await db.from('participants').update({birth_date:clean||null}).eq('id',p.id);
    if(error){alert('Não foi possível salvar a data: '+error.message);return}
    await loadParticipants();
   }),
   btn('Perfil / classificar',()=>{activityPanel.hidden=!activityPanel.hidden},'secondary small-button'),
   notifyLabel,
   btn(codeIds.has(p.id)?'Ver código':'Gerar código',async()=>{
    const codeButton=actions[4];
    if(codeButton?.textContent==='Ocultar código'){codePanel.hidden=true;codeButton.textContent=codeIds.has(p.id)?'Ver código':'Gerar código';return}
    if(codeButton){codeButton.disabled=true;codeButton.textContent='Consultando…'}
    try{
     let result;
     if(codeIds.has(p.id)){
      const {data,error}=await db.functions.invoke('manage-participants',{body:{participant_id:p.id,action:'view'}});
      if(error)throw error;
      if(data?.needs_reset){
       if(!confirm('Este código foi criado antes da consulta segura e não pode ser recuperado. Deseja gerar um novo código?')){if(codeButton)codeButton.textContent='Ver código';return}
       result=await db.functions.invoke('manage-participants',{body:{participant_id:p.id}});
      }else result={data,error:null};
     }else result=await db.functions.invoke('manage-participants',{body:{participant_id:p.id}});
     if(result.error)throw result.error;
     if(!result.data?.success)throw new Error(result.data?.error||'A função não retornou um código. Confira a sessão de administrador e tente novamente.');
     codeIds.add(p.id);codeValue.textContent=result.data.code;codePanel.hidden=false;
     if(!codePanel.contains(birthday)&&p.birth_date)codePanel.append(birthday);
     if(codeButton)codeButton.textContent='Ocultar código';
    }catch(e){let reason=e.message;try{const payload=await e.context?.json();if(payload?.error)reason=payload.error+(payload.missing?.length?' Faltando: '+payload.missing.join(', '):'')+(payload.detail?' ('+payload.detail+')':'')}catch{}alert('Não foi possível gerar/consultar o código: '+reason);if(codeButton)codeButton.textContent=codeIds.has(p.id)?'Ver código':'Gerar código'}
    finally{if(codeButton)codeButton.disabled=false}
   })
  );
  const row=item(box,p.display_name,meta,actions);
  const info=row.firstElementChild;
  info.append(activityPanel,codePanel);
  row.classList.add('participant-card');
 });
}

async function loadSessions(){
 const {data:groups,error:ge}=await db.from('groups').select('id,name').eq('active',true);if(ge)throw ge;
 const {data:sessions,error}=await db.from('study_sessions').select('id,title,description,starts_at,status,group_id,series_id').gte('starts_at',new Date(Date.now()-30*864e5).toISOString()).order('starts_at').limit(150);if(error)throw error;
 const box=$('sessions-list');box.replaceChildren();if(!sessions.length)box.textContent='Nenhum encontro na agenda.';
 sessions.forEach(s=>item(box,s.title,fmt(s.starts_at)+' · '+(groups.find(g=>g.id===s.group_id)?.name||'Grupo')+(s.series_id?' · Recorrente':''),[
 btn('Chamada',()=>openAttendance(s),'primary small-button'),
 btn('Cancelar',async()=>{if(!confirm('Cancelar encontro?'))return;const {error}=await db.from('study_sessions').update({status:'cancelled'}).eq('id',s.id);if(error)return alert(error.message);await loadSessions()},'secondary small-button')
 ]));
 const {data:series,error:se}=await db.from('study_session_series').select('id,title,interval_days,group_id,start_date').eq('active',true).order('created_at',{ascending:false});if(se)throw se;
 const sb=$('series-list');sb.replaceChildren();if(!series.length)sb.textContent='Nenhuma repetição ativa.';
 series.forEach(s=>item(sb,s.title,(s.interval_days===14?'Quinzenal':'Semanal')+' · '+(groups.find(g=>g.id===s.group_id)?.name||'Grupo'),[btn('Encerrar',async()=>{if(!confirm('Encerrar esta repetição?'))return;const {error}=await db.rpc('stop_recurring_study_session',{p_series_id:s.id});if(error)return alert(error.message);await loadSessions()})]));
}
async function openAttendance(s){
 state.attendance=s;$('attendance-panel').hidden=false;$('attendance-title').textContent='Chamada: '+s.title;$('attendance-meta').textContent=fmt(s.starts_at);
 const [p,r,l]=await Promise.all([db.from('participants').select('id,display_name').eq('active',true).order('display_name'),db.from('attendance_records').select('participant_id,status').eq('session_id',s.id),db.from('participant_groups').select('participant_id,group_id')]);if(p.error||r.error||l.error)throw p.error||r.error||l.error;
 const ids=new Set(l.data.filter(x=>x.group_id===s.group_id).map(x=>x.participant_id)),people=p.data.filter(x=>ids.has(x.id)),prev=new Map(r.data.map(x=>[x.participant_id,x.status])),box=$('attendance-list');box.replaceChildren();
 if(!people.length){box.textContent='Nenhum participante ativo vinculado a este grupo.';return}
 people.forEach(person=>{const row=el('div','attendance-row'),name=el('strong','',person.display_name),sel=el('select');sel.dataset.pid=person.id;[['present','Presente'],['absent','Ausente'],['justified','Justificada']].forEach(([v,l])=>sel.add(new Option(l,v)));sel.value=prev.get(person.id)||'present';sel.addEventListener('change',attendanceSummary);row.append(name,sel);box.append(row)});
 attendanceSummary();$('attendance-message').textContent='';
}
function attendanceSummary(){const c={present:0,absent:0,justified:0};document.querySelectorAll('#attendance-list select').forEach(s=>c[s.value]++);$('attendance-summary').textContent='Presentes: '+c.present+' · Ausentes: '+c.absent+' · Justificadas: '+c.justified}
async function loadAttendanceHistory(){
 const {data,error}=await db.from('attendance_records').select('participant_id,status,participants(display_name)').order('recorded_at',{ascending:false}).limit(1000);if(error)throw error;
 const stats=new Map();data.forEach(r=>{if(!stats.has(r.participant_id))stats.set(r.participant_id,{name:r.participants?.display_name||'Participante',present:0,absent:0,justified:0});const x=stats.get(r.participant_id);x[r.status]=(x[r.status]||0)+1});
 const box=$('attendance-history-list');box.replaceChildren();if(!stats.size)box.textContent='Os registros aparecerão aqui.';[...stats.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).forEach(x=>item(box,x.name,'Presenças: '+x.present+' · Ausências: '+x.absent+' · Justificadas: '+x.justified));
}
async function loadTargets(){
 const audience=$('announcement-audience').value,box=$('announcement-targets');box.replaceChildren();if(!['groups','participants'].includes(audience))return;
 const table=audience==='groups'?'groups':'participants',fields=audience==='groups'?'id,name':'id,display_name';const {data,error}=await db.from(table).select(fields).eq('active',true).order(audience==='groups'?'name':'display_name');if(error)throw error;
 data.forEach(x=>{const label=el('label','target-option'),cb=el('input');cb.type='checkbox';cb.value=x.id;label.append(cb,document.createTextNode(audience==='groups'?x.name:x.display_name));box.append(label)});
}
async function loadAnnouncements(){
 const {data,error}=await db.from('announcements').select('id,title,body,priority,audience,published,created_at,media_url,media_type').order('created_at',{ascending:false}).limit(100);if(error)throw error;
 const box=$('announcements-list');box.replaceChildren();if(!data.length)box.textContent='Nenhum aviso cadastrado.';
 data.forEach(a=>item(box,a.title,(a.published?'Publicado':'Rascunho')+' · '+a.audience+' · '+a.priority,[btn(a.published?'Tornar rascunho':'Publicar',async()=>{const {error}=await db.from('announcements').update({published:!a.published}).eq('id',a.id);if(error)return alert(error.message);await loadAnnouncements()}),btn('Excluir',async()=>{if(!confirm('Excluir este aviso?'))return;const {error}=await db.from('announcements').delete().eq('id',a.id);if(error)return alert(error.message);await loadAnnouncements()})]));
}
function showGrowthTab(name){document.querySelectorAll('[data-growth-tab]').forEach(b=>b.classList.toggle('active',b.dataset.growthTab===name));document.querySelectorAll('.growth-panel').forEach(p=>p.hidden=p.id!=='growth-'+name);if(name==='library')loadSpiritual().catch(e=>msg('spiritual-message',e.message));if(name==='sources')loadSources().catch(e=>msg('source-message',e.message));if(name==='verse')Promise.all([loadSources(),loadDailyVerses()]).catch(e=>msg('daily-verse-message',e.message));}
document.querySelectorAll('[data-growth-tab]').forEach(b=>b.addEventListener('click',()=>showGrowthTab(b.dataset.growthTab)));
async function loadSpiritual(){
 const {data,error}=await db.from('spiritual_contents').select('id,title,summary,content_type,published,created_at').neq('content_type','daily_verse').order('created_at',{ascending:false}).limit(150);if(error)throw error;
 const box=$('spiritual-list');box.replaceChildren();if(!data.length)box.textContent='Nenhum conteúdo cadastrado.';
 data.forEach(c=>item(box,c.title,(c.content_type+' · '+(c.published?'Publicado':'Rascunho')),[btn(c.published?'Ocultar':'Publicar',async()=>{const {error}=await db.from('spiritual_contents').update({published:!c.published}).eq('id',c.id);if(error)return alert(error.message);await loadSpiritual()}),btn('Excluir',async()=>{if(!confirm('Excluir conteúdo?'))return;const {error}=await db.from('spiritual_contents').delete().eq('id',c.id);if(error)return alert(error.message);await loadSpiritual()})]));
}
async function loadSources(){
 const {data,error}=await db.from('content_sources').select('id,name,source_url,content_type,active').order('created_at',{ascending:false});if(error)throw error;
 const sourceSelect=$('daily-verse-source');if(sourceSelect){const selected=sourceSelect.value;sourceSelect.replaceChildren(new Option('Selecione a fonte (opcional)',''));(data||[]).filter(x=>x.active).forEach(x=>sourceSelect.add(new Option(x.name,x.id)));if(selected)sourceSelect.value=selected;}
 const box=$('sources-list');box.replaceChildren();if(!data.length)box.textContent='Nenhuma fonte cadastrada.';
 data.forEach(s=>item(box,s.name,s.source_url,[btn(s.active?'Desativar':'Ativar',async()=>{const {error}=await db.from('content_sources').update({active:!s.active}).eq('id',s.id);if(error)return alert(error.message);await loadSources()}),btn('Excluir',async()=>{if(!confirm('Excluir fonte?'))return;const {error}=await db.from('content_sources').delete().eq('id',s.id);if(error)return alert(error.message);await loadSources()})]));
}
async function loadContacts(){
 const {data,error}=await db.from('leader_contacts').select('id,name,role_label,whatsapp,active').order('sort_order').order('name');if(error)throw error;
 const box=$('contacts-list');box.replaceChildren();if(!data.length)box.textContent='Nenhum contato cadastrado.';
 data.forEach(c=>item(box,c.name,(c.role_label||'Liderança')+' · '+(c.whatsapp||'Sem WhatsApp'),[btn(c.active?'Desativar':'Ativar',async()=>{const {error}=await db.from('leader_contacts').update({active:!c.active}).eq('id',c.id);if(error)return alert(error.message);await loadContacts()}),btn('Excluir',async()=>{if(!confirm('Excluir contato?'))return;const {error}=await db.from('leader_contacts').delete().eq('id',c.id);if(error)return alert(error.message);await loadContacts()})]));
}
document.querySelectorAll('.nav-tab[data-view]').forEach(b=>b.addEventListener('click',()=>showSection(b.dataset.view).catch(e=>alert(e.message))));
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;msg('login-message','Entrando…');try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await showAdmin(data.user)}catch(err){msg('login-message',err.message)}finally{b.disabled=false}});
$('logout').addEventListener('click',async()=>{await db.auth.signOut();state.staff=null;$('dashboard-view').hidden=true;$('login-view').hidden=false});
$('participant-form').addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,b=form.querySelector('button');b.disabled=true;
 try{
  const {data,error}=await db.from('participants').insert({
   display_name:$('participant-name').value.trim(),
   participant_type:$('participant-type').value,
   birth_date:$('participant-birth').value||null,
   guardian_name:$('participant-guardian').value.trim()||null,
   guardian_contact:$('participant-contact').value.trim()||null,
   notifications_enabled:$('participant-notifications').checked
  }).select('id').single();
  if(error)throw error;
  const group=$('participant-group').value;
  if(group){const {error}=await db.from('participant_groups').insert({participant_id:data.id,group_id:group});if(error)throw error}
  $('new-code-box').hidden=true;
  if($('participant-create-access').checked){
   const {data:code,error:ce}=await db.functions.invoke('manage-participants',{body:{participant_id:data.id}});
   if(ce){let reason=ce.message;try{const payload=await ce.context?.json();if(payload?.error)reason=payload.error+(payload.missing?.length?' Faltando: '+payload.missing.join(', '):'')+(payload.detail?' ('+payload.detail+')':'')}catch{}throw new Error(reason)}if(!code?.success)throw new Error(code?.error||'Cadastro salvo, mas não foi possível gerar o código.');
   $('new-code-box').hidden=false;$('new-code').textContent=code.code;
   msg('participant-message','Cadastro salvo e código gerado. Entregue-o diretamente ao participante.');
  }else msg('participant-message','Cadastro salvo sem acesso ao app. Você poderá gerar o código depois.');
  form.reset();$('participant-notifications').checked=true;
  await loadParticipants();await dashboard();
 }catch(err){msg('participant-message',err.message)}
 finally{b.disabled=false}
});
$('copy-code').addEventListener('click',()=>navigator.clipboard.writeText($('new-code').textContent).then(()=>msg('participant-message','Código copiado.')));
$('group-form').addEventListener('submit',async e=>{e.preventDefault();try{const {error}=await db.from('groups').insert({name:$('group-name').value.trim(),description:$('group-description').value.trim()||null});if(error)throw error;e.currentTarget.reset();msg('group-message','Grupo criado.');await loadGroups();await dashboard()}catch(x){msg('group-message',x.message)}});
$('refresh-groups').addEventListener('click',()=>loadGroups().catch(e=>alert(e.message)));$('refresh-participants').addEventListener('click',()=>loadParticipants().catch(e=>alert(e.message)));
$('session-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;try{const user=await currentUser(),group=$('session-group').value,interval=Number($('session-repeat').value),base={group_id:group,title:$('session-title').value.trim(),description:$('session-description').value.trim()||null};if(!group)throw new Error('Selecione o grupo.');if(interval){const {error}=await db.from('study_session_series').insert({...base,start_date:$('session-date').value,start_time:$('session-time').value,interval_days:interval,created_by:user.id});if(error)throw error;const {error:ge}=await db.rpc('generate_recurring_study_sessions',{p_horizon_days:365});if(ge)throw ge}else{const starts=new Date($('session-date').value+'T'+$('session-time').value+':00').toISOString();const {error}=await db.from('study_sessions').insert({...base,starts_at:starts,status:'scheduled',created_by:user.id});if(error)throw error}e.currentTarget.reset();$('session-time').value='19:30';msg('session-message','Encontro salvo.');await loadSessions();await dashboard()}catch(x){msg('session-message',x.message)}finally{b.disabled=false}});
$('close-attendance').addEventListener('click',()=>{$('attendance-panel').hidden=true;state.attendance=null});
$('save-attendance').addEventListener('click',async()=>{if(!state.attendance)return;try{const user=await currentUser(),rows=[...document.querySelectorAll('#attendance-list select')].map(s=>({session_id:state.attendance.id,participant_id:s.dataset.pid,status:s.value,recorded_by:user.id}));if(!rows.length)throw new Error('Não há participantes nesta chamada.');const {error}=await db.from('attendance_records').upsert(rows,{onConflict:'session_id,participant_id'});if(error)throw error;msg('attendance-message','Chamada salva com sucesso.');await loadAttendanceHistory()}catch(e){msg('attendance-message',e.message)}});
$('announcement-audience').addEventListener('change',()=>loadTargets().catch(e=>alert(e.message)));
$('announcement-form').addEventListener('submit',async e=>{e.preventDefault();try{const user=await currentUser(),audience=$('announcement-audience').value,mediaFile=$('announcement-media').files?.[0],targets=[...$('announcement-targets').querySelectorAll('input:checked')].map(x=>x.value);if(['groups','participants'].includes(audience)&&!targets.length)throw new Error('Selecione pelo menos um destinatário.');let media_url=null,media_type=null;if(mediaFile){if(mediaFile.size>50*1024*1024)throw new Error('O arquivo deve ter no máximo 50 MB.');if(!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/.test(mediaFile.type))throw new Error('Formato de mídia não permitido.');const path=Date.now()+'-'+crypto.randomUUID()+'-'+mediaFile.name.replace(/[^a-zA-Z0-9._-]/g,'_');const {error:uploadError}=await db.storage.from('announcement-media').upload(path,mediaFile,{contentType:mediaFile.type,upsert:false});if(uploadError)throw uploadError;media_url=db.storage.from('announcement-media').getPublicUrl(path).data.publicUrl;media_type=mediaFile.type.startsWith('video/')?'video':'image'}const {data,error}=await db.from('announcements').insert({title:$('announcement-title').value.trim(),body:$('announcement-body').value.trim(),priority:$('announcement-priority').value,audience,published:$('announcement-publish').value==='true',publish_at:$('announcement-schedule').value?new Date($('announcement-schedule').value).toISOString():null,media_url,media_type,created_by:user.id}).select('id').single();if(error)throw error;if(audience==='groups'){const {error}=await db.from('announcement_group_targets').insert(targets.map(group_id=>({announcement_id:data.id,group_id})));if(error)throw error}if(audience==='participants'){const {error}=await db.from('announcement_participant_targets').insert(targets.map(participant_id=>({announcement_id:data.id,participant_id})));if(error)throw error}e.currentTarget.reset();$('announcement-targets').replaceChildren();msg('announcement-message','Aviso salvo.');await loadAnnouncements();await dashboard()}catch(x){msg('announcement-message',x.message)}});
async function generateSpiritualDraft(){
 const button=$('ai-generate'),status=$('ai-status');
 const theme=$('ai-theme').value.trim();
 const model=$('ai-model').value.trim();
 const endpoint=$('ai-endpoint').value.trim().replace(/\/$/,'');
 const type=$('ai-content-type').value;
 const audience=$('ai-audience').value;
 if(!theme){msg('ai-status','Digite um tema para orientar a criação.');$('ai-theme').focus();return}
 if(!model){msg('ai-status','Informe o nome do modelo instalado no Ollama.');return}
 let localUrl;
 try{localUrl=new URL(endpoint);if(!['localhost','127.0.0.1'].includes(localUrl.hostname))throw new Error('Por segurança, a IA deve apontar para o Ollama deste computador (localhost).')}
 catch(e){msg('ai-status',e.message||'Endereço local inválido.');return}
 button.disabled=true;button.textContent='Preparando conteúdo…';msg('ai-status','Conectando ao Ollama neste computador…');
 const labels={devotional:'devocional cristão',study:'estudo bíblico',video:'pauta de recomendação de vídeo',bible_reading:'plano de leitura bíblica',sermon:'roteiro de mensagem',daily_verse:'sugestão de versículo do dia e reflexão curta'};
 const systemPrompt=`Você é um assistente editorial cristão da IPR SOIFORTES. Produza material em português brasileiro, claro, acolhedor, bíblico e adequado ao público informado. Não substitua a Bíblia nem a liderança pastoral. Não invente versículos, citações, autores, estatísticas, vídeos, canais ou URLs. Quando não tiver certeza de uma referência bíblica, escolha uma referência conhecida e peça conferência da liderança. Evite aconselhamento clínico e promessas espirituais simplistas. Não trate temas controversos como consenso; sinalize para revisão pastoral. Responda SOMENTE JSON válido, sem markdown, com as chaves: title, summary, body, reference, search_query. Todas devem ser strings. Para devocional: body com leitura/reflexão, aplicação prática e oração curta. Para estudo: body com objetivo, texto bíblico para leitura, introdução, 3 pontos, perguntas para conversa e aplicação. Para plano de leitura: body com dias, passagens e uma pergunta breve por dia. Para roteiro de mensagem: body com tema, texto-base, introdução, pontos, aplicação e conclusão. Para vídeo: NÃO indique vídeo específico, canal, URL ou título como se existisse; crie uma pauta editorial e em search_query escreva termos para a liderança pesquisar no YouTube e verificar manualmente. Para versículo do dia: sugira somente uma referência bíblica conhecida e uma reflexão breve; NÃO invente nem transcreva o texto do versículo, deixe body como reflexão e preencha reference; a liderança vai conferir e colar o texto de uma tradução autorizada. Para qualquer formato, mantenha conteúdo original, respeitoso e adequado a ${audience}. `;
 const userPrompt=`Crie um rascunho de ${labels[type]||type} para ${audience}. Tema: ${theme}. Inclua uma referência bíblica pertinente e uma estrutura prática. Não publique nada.`;
 try{
  const response=await fetch(endpoint+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:systemPrompt},{role:'user',content:userPrompt}],stream:false,format:'json',options:{temperature:0.65}})});
  if(!response.ok)throw new Error('Ollama respondeu com HTTP '+response.status+'. Confira se o serviço está ativo e se o modelo está instalado.');
  const payload=await response.json();
  const raw=payload?.message?.content;
  if(!raw)throw new Error('O modelo não retornou conteúdo. Tente novamente.');
  let draft;try{draft=JSON.parse(raw)}catch{throw new Error('A resposta da IA não veio em formato válido. Tente novamente.')}
  for(const key of ['title','summary','body'])if(typeof draft[key]!=='string'||!draft[key].trim())throw new Error('A IA não preencheu todos os campos. Tente novamente.');
  if(type==='daily_verse'){
   $('daily-verse-date').value=new Date().toISOString().slice(0,10);$('daily-verse-reference').value=draft.reference?.trim()||'';$('daily-verse-text').value='';$('daily-verse-reflection').value=draft.body.trim();$('daily-verse-source').value='';$('daily-verse-published').value='false';
   editingDailyVerseId=null;$('daily-verse-form-title').textContent='Preparar versículo';$('daily-verse-cancel').hidden=true;showGrowthTab('verse');
   msg('ai-status','Sugestão pronta. Confira a referência, cole o texto bíblico de uma fonte confiável e salve como rascunho para revisar.');$('daily-verse-reference').focus();
  }else{
   $('spiritual-title').value=draft.title.trim().slice(0,180);const ref=draft.reference?.trim()?('Referência bíblica: '+draft.reference.trim()):'Referência bíblica: conferir com a liderança.';const search=type==='video'&&draft.search_query?.trim()?(' | Busca sugerida no YouTube: '+draft.search_query.trim()):'';$('spiritual-summary').value=(draft.summary.trim()+' | '+ref+search).slice(0,1000);$('spiritual-type').value=type;$('spiritual-body').value=draft.body.trim();$('spiritual-url').value='';$('spiritual-published').value='false';showGrowthTab('library');msg('ai-status','Rascunho criado. Revise o conteúdo e publique somente quando estiver aprovado.');$('spiritual-title').focus();
  }
 }catch(error){
  const message=error instanceof TypeError?'Não consegui acessar o Ollama local. Abra o Ollama e configure OLLAMA_ORIGINS para permitir https://alancristofer09.github.io.':error.message;
  msg('ai-status',message);
 }finally{button.disabled=false;button.textContent='✦ Gerar rascunho'}
}
$('ai-generate').addEventListener('click',generateSpiritualDraft);
async function loadDailyVerses(){
 const {data,error}=await db.from('spiritual_contents').select('id,title,summary,body,publish_date,verse_reference,source_id,published,content_sources(name)').eq('content_type','daily_verse').order('publish_date',{ascending:false}).limit(120);if(error)throw error;
 const box=$('daily-verses-list');box.replaceChildren();if(!data?.length){box.textContent='Nenhum versículo preparado ainda.';return}
 data.forEach(v=>item(box,v.verse_reference||v.title,(new Date(v.publish_date+'T12:00:00').toLocaleDateString('pt-BR')+' · '+(v.published?'Publicado':'Rascunho')+' · '+(v.content_sources?.name||'Sem fonte vinculada')),[
  btn('Editar',()=>{editingDailyVerseId=v.id;$('daily-verse-date').value=v.publish_date;$('daily-verse-reference').value=v.verse_reference||'';$('daily-verse-text').value=v.summary||'';$('daily-verse-reflection').value=v.body||'';$('daily-verse-source').value=v.source_id||'';$('daily-verse-published').value=String(v.published);$('daily-verse-form-title').textContent='Editar versículo';$('daily-verse-cancel').hidden=false;$('daily-verse-form').scrollIntoView({behavior:'smooth',block:'start'})}),
  btn(v.published?'Retirar':'Publicar',async()=>{if(!v.published){const {error:unpublishError}=await db.from('spiritual_contents').update({published:false}).eq('content_type','daily_verse').eq('publish_date',v.publish_date);if(unpublishError)return alert(unpublishError.message)}const {error}=await db.from('spiritual_contents').update({published:!v.published}).eq('id',v.id);if(error)return alert(error.message);await loadDailyVerses()}),
  btn('Excluir',async()=>{if(!confirm('Excluir este versículo?'))return;const {error}=await db.from('spiritual_contents').delete().eq('id',v.id);if(error)return alert(error.message);await loadDailyVerses()})
 ]));
}
function resetDailyVerseForm(){editingDailyVerseId=null;$('daily-verse-form').reset();$('daily-verse-date').value=new Date().toISOString().slice(0,10);$('daily-verse-form-title').textContent='Preparar versículo';$('daily-verse-cancel').hidden=true}
$('daily-verse-date').value=new Date().toISOString().slice(0,10);
$('daily-verse-cancel').addEventListener('click',resetDailyVerseForm);
$('daily-verse-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button[type="submit"]');b.disabled=true;try{const date=$('daily-verse-date').value,published=$('daily-verse-published').value==='true';const payload={title:$('daily-verse-reference').value.trim(),verse_reference:$('daily-verse-reference').value.trim(),summary:$('daily-verse-text').value.trim(),body:$('daily-verse-reflection').value.trim()||null,publish_date:date,source_id:$('daily-verse-source').value||null,content_type:'daily_verse',audience:'all',published,created_by:(await currentUser()).id};if(published){const {error:unpublishError}=await db.from('spiritual_contents').update({published:false}).eq('content_type','daily_verse').eq('publish_date',date).neq('id',editingDailyVerseId||'00000000-0000-0000-0000-000000000000');if(unpublishError)throw unpublishError}const query=editingDailyVerseId?db.from('spiritual_contents').update(payload).eq('id',editingDailyVerseId):db.from('spiritual_contents').insert(payload);const {error}=await query;if(error)throw error;msg('daily-verse-message',published?'Versículo publicado!':'Versículo salvo como rascunho.');resetDailyVerseForm();await loadDailyVerses()}catch(x){msg('daily-verse-message',x.message)}finally{b.disabled=false}});
$('spiritual-form').addEventListener('submit',async e=>{e.preventDefault();try{const user=await currentUser(),{error}=await db.from('spiritual_contents').insert({title:$('spiritual-title').value.trim(),summary:$('spiritual-summary').value.trim()||null,content_type:$('spiritual-type').value,body:$('spiritual-body').value.trim()||null,external_url:$('spiritual-url').value.trim()||null,published:$('spiritual-published').value==='true',created_by:user.id});if(error)throw error;e.currentTarget.reset();msg('spiritual-message','Conteúdo salvo.');await loadSpiritual()}catch(x){msg('spiritual-message',x.message)}});
$('source-form').addEventListener('submit',async e=>{e.preventDefault();try{const user=await currentUser(),{error}=await db.from('content_sources').insert({name:$('source-name').value.trim(),source_url:$('source-url').value.trim(),content_type:$('source-type').value,created_by:user.id});if(error)throw error;e.currentTarget.reset();msg('source-message','Fonte cadastrada.');await loadSources()}catch(x){msg('source-message',x.message)}});
function normalizeWhatsApp(value){let digits=String(value||'').replace(/\D/g,'');if(digits.length===10||digits.length===11)digits='55'+digits;if(digits.length<12||digits.length>13||!digits.startsWith('55'))throw new Error('Informe o WhatsApp com código do Brasil, DDD e número. Ex.: 5511999999999.');return digits}
$('contact-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;try{const phone=normalizeWhatsApp($('contact-whatsapp').value);const {error}=await db.from('leader_contacts').insert({name:$('contact-name').value.trim(),role_label:$('contact-role').value.trim()||null,whatsapp:phone});if(error)throw error;e.currentTarget.reset();msg('contact-message','Contato salvo! O jovem poderá abrir uma conversa diretamente pelo WhatsApp.');await loadContacts()}catch(x){msg('contact-message',x.message)}finally{button.disabled=false}});
$('participant-login-form').addEventListener('submit',async e=>{e.preventDefault();try{const code=$('participant-code').value.trim(),{data,error}=await db.functions.invoke('participant-login',{body:{code}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Código inválido.');state.youthToken=data.session_token;state.youth=data.participant;sessionStorage.setItem('ipr_youth_token',state.youthToken);sessionStorage.setItem('ipr_youth_profile',JSON.stringify(state.youth));await showYouth()}catch(x){msg('participant-login-message',x.message)}});
async function youthCall(action){const {data,error}=await db.functions.invoke('participant-portal',{body:{session_token:state.youthToken,action}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Não foi possível carregar.');return data}
async function showYouth(){ $('login-view').hidden=true;$('dashboard-view').hidden=true;$('youth-view').hidden=false;$('youth-name').textContent=state.youth.display_name;await youthSection('home')}

async function youthSection(name){
 document.querySelectorAll('.youth-section').forEach(s=>s.hidden=s.id!=='youth-'+name);
 document.querySelectorAll('[data-youth]').forEach(b=>b.classList.toggle('active',b.dataset.youth===name));
 const data=await youthCall(name==='home'?'home':name);
 const key=name==='home'?'youth-daily-word':name==='word'?'youth-devotionals':name==='study'?'youth-studies':name==='videos'?'youth-videos-list':name==='announcements'?'youth-announcements-list':'youth-contacts-list';
 const box=$(key);box.replaceChildren();
 const arr=name==='home'?(data.contents||[]):name==='word'?(data.contents||[]):name==='study'?(data.contents||[]):name==='videos'?(data.contents||[]):name==='announcements'?(data.announcements||[]):(data.contacts||[]);
 if(name==='home'){
  const verse=data.daily_verse,verseBox=$('youth-daily-verse');verseBox.replaceChildren();if(verse){const quote=el('div','verse-text','“'+verse.summary+'”'),ref=el('div','verse-reference',verse.verse_reference),reflection=el('p','verse-reflection',verse.body||'');verseBox.append(quote,ref,reflection);if(verse.content_sources?.name)verseBox.append(el('small','verse-source','Fonte: '+verse.content_sources.name))}else verseBox.append(el('p','muted','O versículo do dia será publicado em breve.'));
  const word=arr[0];
  if(word){const title=el('h2','',word.title||'Palavra para hoje'),body=el('p','',word.summary||word.body||'Reserve alguns minutos para refletir e colocar essa palavra em prática.');box.append(title,body)}
  else box.textContent='Uma nova reflexão será publicada em breve. Enquanto isso, medite no versículo do dia.';
  const next=data.next_session;
  $('youth-next-event').textContent=next?next.title+' · '+fmt(next.starts_at):'Nenhum encontro programado no momento.';
  return;
 }
 if(!arr.length){box.textContent='Nenhum conteúdo disponível por enquanto.';return}
 arr.forEach(x=>{
  const card=el('article','panel youth-card'),h=el('h2','',x.title||x.name),p=el('p','',x.body||x.summary||x.role_label||'');
  if(x.media_url){const m=x.media_type==='video'?el('video','announcement-media'):el('img','announcement-media');m.src=x.media_url;if(x.media_type==='video'){m.controls=true;m.preload='metadata'}else m.alt=x.title||'Imagem do aviso';const o=el('div','announcement-overlay');o.append(h,p);card.classList.add('announcement-visual');card.append(m,o)}else card.append(h,p);
  if(x.external_url){const a=el('a','','Abrir conteúdo');a.href=x.external_url;a.target='_blank';a.rel='noopener';card.append(a)}
  if(x.whatsapp){const a=el('a','whatsapp-contact-link','Conversar com '+(x.name||'a liderança')+' pelo WhatsApp');let wa=x.whatsapp.replace(/\D/g,'');if(wa.length===10||wa.length===11)wa='55'+wa;a.href='https://wa.me/'+wa;a.target='_blank';a.rel='noopener';card.append(a)}
  box.append(card);
 });
}
document.querySelectorAll('[data-youth]').forEach(b=>b.addEventListener('click',()=>youthSection(b.dataset.youth).catch(e=>alert(e.message))));
$('youth-logout').addEventListener('click',async()=>{try{if(state.youthToken)await db.functions.invoke('participant-portal',{body:{session_token:state.youthToken,action:'logout'}})}finally{state.youthToken=null;state.youth=null;sessionStorage.removeItem('ipr_youth_token');sessionStorage.removeItem('ipr_youth_profile');$('youth-view').hidden=true;$('login-view').hidden=false}});
const {data:{session}}=await db.auth.getSession();if(session?.user){try{await showAdmin(session.user)}catch(e){msg('login-message',e.message)}}else{const savedToken=sessionStorage.getItem('ipr_youth_token'),savedProfile=sessionStorage.getItem('ipr_youth_profile');if(savedToken&&savedProfile){try{state.youthToken=savedToken;state.youth=JSON.parse(savedProfile);await youthCall('home');await showYouth()}catch{state.youthToken=null;state.youth=null;sessionStorage.removeItem('ipr_youth_token');sessionStorage.removeItem('ipr_youth_profile')}}}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
