import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const SUPABASE_URL='https://qztqcjgpczxpypfjvkfc.supabase.co';
const KEY='sb_publishable_Y8kxfB_b9_X5-D5IOmLG7w_aobU_-J3';
const db=createClient(SUPABASE_URL,KEY);
const $=id=>document.getElementById(id);
function parseAppUrl(raw){const a=document.createElement('a');a.href=String(raw||'').trim();if(!/^https?:$/.test(a.protocol)||!a.hostname)throw new Error('Informe um link válido começando com https:// ou http://.');return a;}
function detectSourceFormat(raw){
 try{
  const u=new URL(String(raw||'').trim()),h=u.hostname.toLowerCase(),p=u.pathname.toLowerCase();
  if(/youtube\.com$|youtu\.be$/.test(h))return {kind:'video',label:/\/(watch|shorts|live)\b/.test(p)||h==='youtu.be'?'Vídeo individual do YouTube':/\/(videos|streams)\/?$/.test(p)?'Aba de vídeos do YouTube':'Canal do YouTube'};
  if(/vimeo\.com$/.test(h))return {kind:'video',label:'Vídeo ou canal do Vimeo'};
  if(/tiktok\.com$/.test(h))return {kind:'video',label:'Perfil ou vídeo do TikTok'};
  if(/instagram\.com$/.test(h))return {kind:'external',label:'Perfil ou publicação do Instagram'};
  if(/facebook\.com$|fb\.watch$/.test(h))return {kind:'external',label:'Página ou vídeo do Facebook'};
  if(/t\.me$|telegram\.me$/.test(h))return {kind:'external',label:'Canal ou publicação do Telegram'};
  if(/\.(rss|atom|xml)$/.test(p)||/[?&](format|output)=((rss)|(atom))\b/.test(u.search))return {kind:'rss',label:'Feed RSS / Atom'};
  if(/bibliaon\.com|api\.midvash\.com/.test(h))return {kind:'bible',label:'Fonte bíblica / versículo'};
  if(/\.json$/.test(p)||/\/(api|v[0-9]+)\//.test(p))return {kind:'external',label:'API / JSON (formato será confirmado ao consultar)'};
  return {kind:'external',label:'Site ou página web'};
 }catch{return {kind:'external',label:'Aguardando um link válido'}}
}
function updateDetectedSourceType(){
 const input=$('source-url'),hint=$('source-detected-type');if(!input||!hint)return;
 const detected=detectSourceFormat(input.value);hint.textContent='Identificação automática: '+detected.label;
 const select=$('source-kind');if(select)select.value=detected.kind;
}
const APP_VERSION='0.3.00';
if($('app-version'))$('app-version').textContent='v'+APP_VERSION;
const state={staff:null,adminUser:null,adminParticipantMode:false,attendance:null,youthToken:null,youth:null,youthProfile:null,groups:[],pushRegistered:false,pushEndpoint:null};
let youthNoticeMonitorTimer=null;
let communityChatPollTimer=null;
let youthHomeCarouselTimer=null;
let youthKnownNoticeIds=new Set();
let calendarFocusSessionId=null,calendarFocusParticipantId=null;
let participantListFilter='all',participantSearchTerm='',participantSearchTimer=null;
let calendarMonth=new Date(),selectedCalendarDate=new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0'),calendarSessions=[],calendarAttendance=new Map();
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
function renderGroupPicker(container,selected=[]){container.replaceChildren();if(!state.groups?.length){container.textContent='Nenhuma função cadastrada ainda.';return}state.groups.forEach(g=>{const l=el('label','target-option'),c=el('input');c.type='checkbox';c.value=g.id;c.checked=selected.includes(g.id);l.append(c,document.createTextNode(g.name));container.append(l)})}
function selectedGroupIds(c){return [...c.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value)}
async function loadGroups(){
 const {data,error}=await db.from('groups').select('id,name,description,active').eq('active',true).order('name');if(error)throw error;
 state.groups=data||[];renderGroupPicker($('participant-groups-picker'),[]);
 const [{data:links,error:le},{data:people,error:pe}]=await Promise.all([db.from('participant_groups').select('group_id,participant_id'),db.from('participants').select('id,display_name').eq('active',true)]);
 if(le||pe)throw le||pe;const names=new Map((people||[]).map(p=>[p.id,p.display_name])),box=$('groups-list');box.replaceChildren();
 if(!state.groups.length){box.textContent='Nenhuma função cadastrada.';return}
 state.groups.forEach(g=>{const assigned=(links||[]).filter(x=>x.group_id===g.id).map(x=>names.get(x.participant_id)).filter(Boolean),row=el('div','group-compact-row');row.append(el('strong','',g.name),el('span','',assigned.length+' participante'+(assigned.length===1?'':'s')));box.append(row)});
 const summary=document.querySelector('.group-manager summary .group-manager-count');if(summary)summary.textContent=state.groups.length+' funções cadastradas';
}
async function currentUser(){const {data:{user},error}=await db.auth.getUser();if(error||!user)throw new Error('Sua sessão expirou. Entre novamente.');return user}
async function showAdmin(user){
 const {data:staff,error}=await db.from('staff_members').select('role,active').eq('user_id',user.id).maybeSingle();
 if(error||!staff?.active){await db.auth.signOut();throw new Error('Usuário sem permissão ativa na liderança.')}
 state.staff=staff;state.adminUser=user;state.adminParticipantMode=false;state.isOwner=user.id==='6b2d79d6-dec9-4aa5-821a-47007111dc29';const isOwner=state.isOwner;const ownerTab=$('administrators-nav-tab');if(ownerTab)ownerTab.hidden=!isOwner;const pastoralTab=$('pastoral-nav-tab');if(pastoralTab)pastoralTab.hidden=!['admin','leader'].includes(staff.role);const communityTab=document.querySelector('.admin-nav [data-view="community"]');if(communityTab)communityTab.hidden=!['admin','leader'].includes(staff.role);const quickPastoral=document.querySelector('.admin-quick-card[data-view="pastoral"]');if(quickPastoral)quickPastoral.hidden=!['admin','leader'].includes(staff.role);const quickCommunity=document.querySelector('.admin-quick-card[data-view="community"]');if(quickCommunity)quickCommunity.hidden=!['admin','leader'].includes(staff.role);const fabPastoral=document.querySelector('#admin-fab-menu [data-view="pastoral"]');if(fabPastoral)fabPastoral.hidden=!['admin','leader'].includes(staff.role);const fabCommunity=document.querySelector('#admin-fab-menu [data-view="community"]');if(fabCommunity)fabCommunity.hidden=!['admin','leader'].includes(staff.role);const fabOwner=$('admin-fab-administrators');if(fabOwner)fabOwner.hidden=!isOwner;$('admin-floating-nav').hidden=false;$('login-view').hidden=true;$('youth-view').hidden=true;$('dashboard-view').hidden=false;
 $('staff-name').textContent=user.user_metadata?.display_name||user.email?.split('@')[0]||'liderança';
 const participantCard=$('admin-participant-card'),switchButton=$('admin-participant-open');if(participantCard)participantCard.hidden=true;try{const {data,error}=await db.functions.invoke('participant-portal',{body:{action:'admin_linked_profile'}});if(!error&&data?.success&&data.linked&&data.participant){if(participantCard)participantCard.hidden=false;const participantName=$('admin-participant-name');if(participantName)participantName.textContent=data.participant.display_name||'Perfil vinculado';if(switchButton)switchButton.disabled=false}}catch(e){console.warn('Não foi possível verificar o vínculo de participante',e)}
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

let movementExerciseRowCount=0;
function addMovementExerciseRow(){
 const box=$('movement-exercise-editor');if(box.children.length>=10)return msg('movement-admin-message','O limite é de 10 exercícios por desafio.');
 const row=el('div','movement-exercise-row'),head=el('div','movement-exercise-row-head');
 head.append(el('strong','','Exercício '+(box.children.length+1)));
 const remove=btn('Remover',()=>{row.remove();[...box.children].forEach((r,i)=>r.querySelector('strong').textContent='Exercício '+(i+1))},'secondary small-button');head.append(remove);
 const typeLabel=el('label','','Tipo'),type=el('select');[['bible_reading','Leitura bíblica'],['timed','Exercício com tempo'],['memorize','Memorização'],['action','Ação prática']].forEach(([v,t])=>{const o=el('option','',t);o.value=v;type.append(o)});typeLabel.append(type);
 const titleLabel=el('label','','Nome do exercício'),title=el('input');title.maxLength=140;title.required=true;title.placeholder='Ex.: Leia Tiago 1:2-8';titleLabel.append(title);
 const instructionLabel=el('label','','Instrução'),instruction=el('textarea');instruction.rows=2;instruction.maxLength=1200;instruction.required=true;instruction.placeholder='Descreva exatamente o que o jovem deve fazer.';instructionLabel.append(instruction);
 const rowGrid=el('div','movement-date-grid'),minutesLabel=el('label','','Tempo mínimo (minutos)'),minutes=el('input');minutes.type='number';minutes.min='0';minutes.max='1440';minutes.value=type.value==='bible_reading'?'3':'0';minutesLabel.append(minutes);
 const pointsLabel=el('label','','XP'),points=el('input');points.type='number';points.min='0';points.max='1000';points.value='10';pointsLabel.append(points);rowGrid.append(minutesLabel,pointsLabel);
 const refLabel=el('label','','Referência bíblica (opcional)'),ref=el('input');ref.maxLength=100;ref.placeholder='Ex.: Tiago 1:2-8';refLabel.append(ref);
 const textLabel=el('label','','Texto bíblico para leitura dentro do app (opcional)'),text=el('textarea');text.rows=4;text.maxLength=12000;text.placeholder='Cole aqui o trecho bíblico para abrir no leitor interno.';textLabel.append(text);
 type.addEventListener('change',()=>{if(type.value==='bible_reading'&&Number(minutes.value)<1)minutes.value='3';if(type.value==='action'&&Number(minutes.value)<1)minutes.value='0'});
 row.append(head,typeLabel,titleLabel,instructionLabel,rowGrid,refLabel,textLabel);box.append(row);
}
function readMovementExerciseRows(){
 return [...$('movement-exercise-editor').children].map((row,i)=>{
  const fields=row.querySelectorAll('input,textarea,select');
  const [type,title,instruction,minutes,points,reference,text]=fields;
  return {position:i+1,exercise_type:type.value,title:title.value.trim(),instruction:instruction.value.trim(),minimum_seconds:Math.max(0,Math.round(Number(minutes.value||0)*60)),points:Number(points.value||0),scripture_reference:reference.value.trim()||null,scripture_text:text.value.trim()||null};
 }).filter(x=>x.title&&x.instruction);
}
async function loadMovementAdmin(){
 const box=$('movement-admin-list');if(!box)return;
 const {data,error}=await db.from('movement_challenges').select('id,title,theme,week_start,week_end,published,reward_points').order('week_start',{ascending:false}).limit(40);
 if(error){box.textContent='Não foi possível carregar a programação: '+error.message;return}
 box.replaceChildren();if(!data?.length){box.textContent='Nenhum desafio programado. Crie o primeiro desafio semanal.';return}
 for(const challenge of data){
  const row=el('article','movement-admin-item'),info=el('div'),date=el('small','',new Date(challenge.week_start+'T12:00:00').toLocaleDateString('pt-BR')+' até '+new Date(challenge.week_end+'T12:00:00').toLocaleDateString('pt-BR'));
  info.append(el('strong','',challenge.title),el('p','',challenge.theme||'Sem tema adicional'),date);
  const status=el('span','movement-status',challenge.published?'Publicado':'Rascunho');
  const actions=el('div','session-actions');
  actions.append(status,btn(challenge.published?'Despublicar':'Publicar',async()=>{const {error}=await db.from('movement_challenges').update({published:!challenge.published,updated_at:new Date().toISOString()}).eq('id',challenge.id);if(error)alert(error.message);else loadMovementAdmin()},'secondary small-button'));
  actions.append(btn('Ver exercícios',async()=>{const {data:items,error}=await db.from('movement_exercises').select('position,title,instruction,minimum_seconds,points,exercise_type,scripture_reference').eq('challenge_id',challenge.id).order('position');if(error)return alert(error.message);alert((items||[]).map(x=>x.position+'. '+x.title+' ('+Math.round(x.minimum_seconds/60)+' min) — '+x.instruction).join('\n\n')||'Sem exercícios.')},'secondary small-button'));
  row.append(info,actions);box.append(row);
 }
}
$('participant-add-shortcut')?.addEventListener('click',()=>{const form=$('participant-form')?.closest('details');if(form){form.open=true;form.scrollIntoView({behavior:'smooth',block:'start'});$('participant-name')?.focus()}});
$('participant-search')?.addEventListener('input',event=>{participantSearchTerm=event.target.value.trim();clearTimeout(participantSearchTimer);participantSearchTimer=setTimeout(()=>loadParticipants().catch(error=>console.error('Falha na busca de participantes',error)),220)});
$('movement-add-exercise')?.addEventListener('click',addMovementExerciseRow);
if($('movement-exercise-editor')&&!$('movement-exercise-editor').children.length)addMovementExerciseRow();
if($('movement-week-start')&&$('movement-week-end')){
 const today=new Date(),daysUntilMonday=(8-today.getDay())%7||7,nextMonday=new Date(today);nextMonday.setDate(today.getDate()+daysUntilMonday);const nextSunday=new Date(nextMonday);nextSunday.setDate(nextMonday.getDate()+6);
 const localDate=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 $('movement-week-start').value=localDate(nextMonday);$('movement-week-end').value=localDate(nextSunday);
}
$('movement-challenge-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const button=e.currentTarget.querySelector('button[type="submit"]'),exercises=readMovementExerciseRows();
 if(!exercises.length)return msg('movement-admin-message','Adicione pelo menos um exercício.');
 if(exercises.some(x=>['bible_reading','memorize'].includes(x.exercise_type)&&!x.scripture_text))return msg('movement-admin-message','Leituras e exercícios de memorização precisam ter o texto bíblico para abrir dentro do app.');
 if(exercises.length>10)return msg('movement-admin-message','O limite é de 10 exercícios.');
 const start=$('movement-week-start').value,end=$('movement-week-end').value;
 if(!start||!end||end<start)return msg('movement-admin-message','Confira as datas da semana.');
 const {data:overlap,error:overlapError}=await db.from('movement_challenges').select('id').lte('week_start',end).gte('week_end',start).limit(1);if(overlapError)return msg('movement-admin-message','Não foi possível validar as datas: '+overlapError.message);if(overlap?.length)return msg('movement-admin-message','Já existe um desafio programado para algum dia desse período. Escolha outra semana.');
 button.disabled=true;
 try{
  const {data:challenge,error}=await db.from('movement_challenges').insert({title:$('movement-title').value.trim(),theme:$('movement-theme').value.trim()||null,description:$('movement-description').value.trim()||null,week_start:start,week_end:end,reward_points:Number($('movement-reward').value||0),published:false}).select('id').single();
  if(error)throw error;
  const rows=exercises.map(x=>({...x,challenge_id:challenge.id}));
  const {error:exerciseError}=await db.from('movement_exercises').insert(rows);if(exerciseError){await db.from('movement_challenges').delete().eq('id',challenge.id);throw exerciseError}
  msg('movement-admin-message','Desafio salvo como rascunho. Publique na programação quando estiver pronto.');
  e.currentTarget.reset();$('movement-reward').value='100';$('movement-exercise-editor').replaceChildren();addMovementExerciseRow();await loadMovementAdmin();
 }catch(err){msg('movement-admin-message','Não foi possível salvar: '+err.message)}finally{button.disabled=false}
});
async function renderMovement(){
 const box=$('youth-movement-content');box.replaceChildren();
 const data=await youthCall('movement');
 if(!data.challenge){box.append(el('section','panel movement-empty', 'O próximo desafio ainda está sendo preparado. Volte em breve!'));return}
 const challenge=data.challenge,done=new Map((data.completions||[]).map(x=>[x.exercise_id,x]));
 const header=el('section','panel movement-hero');header.append(el('span','eyebrow','DESAFIO DA SEMANA'),el('h2','',challenge.title),el('p','',challenge.theme||challenge.description||'Um passo de cada vez.'));if(challenge.description)header.append(el('p','muted',challenge.description));
 const total=data.exercises?.length||0,completed=data.exercises.filter(x=>done.has(x.id)).length;
 const progress=el('div','movement-progress'),progressTop=el('div','movement-progress-top');progressTop.append(el('strong','',completed+' de '+total+' exercícios concluídos'),el('span','',completed===total?'Treino completo!':'Em andamento'));const bar=el('div','movement-progress-bar'),fill=el('span');fill.style.width=(total?completed/total*100:0)+'%';bar.append(fill);progress.append(progressTop,bar);header.append(progress);box.append(header);
 const list=el('section','panel movement-exercise-list movement-task-list');list.append(el('div','movement-task-heading','Sua lista de hoje'));
 data.exercises.forEach(exercise=>{
  const isDone=done.has(exercise.id),duration=Math.max(0,Number(exercise.minimum_seconds||0));
  const card=el('article','movement-exercise-card movement-task-row');
  card.classList.toggle('is-completed',isDone);
  const check=el('span','movement-task-check',isDone?'✓':'');
  const typeLabels={bible_reading:'LEITURA BÍBLICA',timed:'EXERCÍCIO COM TEMPO',memorize:'MEMORIZAÇÃO',action:'AÇÃO PRÁTICA'};
  const kind=typeLabels[exercise.exercise_type]||'EXERCÍCIO';
  const toggle=el('button','movement-task-toggle');
  toggle.type='button';toggle.setAttribute('aria-expanded','false');
  const number=el('span','movement-exercise-number','EXERCÍCIO '+String(exercise.position).padStart(2,'0'));
  const title=el('strong','movement-task-title',exercise.title);
  const info=el('span','movement-task-subtitle',kind+(duration>0?' · '+Math.ceil(duration/60)+' min':''));
  const arrow=el('span','movement-task-arrow','⌄');
  const summary=el('span','movement-task-summary');summary.append(number,title,info);
  toggle.append(check,summary,arrow);
  const details=el('div','movement-task-details');details.hidden=true;
  details.append(el('p','movement-task-instruction',exercise.instruction));
  if(exercise.scripture_reference)details.append(el('strong','movement-scripture-reference','📖 '+exercise.scripture_reference));
  if(exercise.scripture_text){const reader=el('details','movement-scripture-reader'),readerTitle=el('summary','','Ler o texto bíblico aqui'),readerText=el('div','movement-scripture-text',exercise.scripture_text);reader.append(readerTitle,readerText);details.append(reader)}
  const actions=el('div','movement-exercise-actions');
  if(isDone){actions.append(el('span','movement-completed','✓ Concluído • +'+(done.get(exercise.id).points_awarded||exercise.points||0)+' XP'))}
  else if(duration>0){
   const time=el('strong','movement-timer',''+Math.ceil(duration/60)+' min');
   const start=btn('▶ Iniciar cronômetro',()=>startMovementTimer(exercise,time,start,finish,done,challenge),'primary small-button');
   const finish=btn('Concluir exercício',()=>completeMovementExercise(exercise,duration,done,challenge),'secondary small-button');finish.disabled=true;
   actions.append(time,start,finish);
   if(exercise.exercise_type==='bible_reading'&&!exercise.scripture_text)start.disabled=true;
  }else actions.append(btn('✓ Marcar como concluído',()=>completeMovementExercise(exercise,0,done,challenge),'primary small-button'));
  details.append(actions);
  toggle.addEventListener('click',()=>{const open=details.hidden;details.hidden=!open;toggle.setAttribute('aria-expanded',String(open));card.classList.toggle('is-open',open);arrow.textContent=open?'⌃':'⌄';});
  card.append(toggle,details);list.append(card);
 });
 box.append(list);
 const feed=el('section','panel movement-feed');feed.append(el('h3','','🏆 Movimento da galera'));if(!data.feed?.length)feed.append(el('p','muted','As primeiras conquistas aparecerão aqui.'));else data.feed.slice(0,12).forEach(x=>feed.append(el('p','movement-feed-item',x.name+' concluiu '+x.exercise+' 💪')));box.append(feed);
}
let movementTimer=null,movementTimerContext=null;
function startMovementTimer(exercise,timeLabel,startButton,finishButton,done,challenge){
 if(movementTimerContext)movementTimerContext.pause();
 if(movementTimer)clearInterval(movementTimer);
 let elapsed=0,started=Date.now(),paused=true;
 const key='ipr-movement-'+exercise.id;
 try{elapsed=Number(sessionStorage.getItem(key)||0)}catch{}
 const tick=()=>{
  if(paused)return;
  const total=elapsed+Math.floor((Date.now()-started)/1000),remaining=Math.max(0,exercise.minimum_seconds-total);
  timeLabel.textContent=remaining>0?Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'):'Tempo concluído';
  if(remaining<=0){clearInterval(movementTimer);movementTimer=null;movementTimerContext=null;document.removeEventListener('visibilitychange',movementVisibilityHandler);finishButton.disabled=false;finishButton.textContent='✓ Marcar como feito';startButton.disabled=true;startButton.textContent='Tempo cumprido';}
 };
 const pause=()=>{if(!paused){elapsed+=Math.floor((Date.now()-started)/1000);paused=true;try{sessionStorage.setItem(key,String(elapsed))}catch{}if(movementTimer)clearInterval(movementTimer);movementTimer=null}};
 const resume=()=>{if(paused){paused=false;started=Date.now();movementTimer=setInterval(tick,500);tick()}};
 movementTimerContext={pause,resume};document.removeEventListener('visibilitychange',movementVisibilityHandler);document.addEventListener('visibilitychange',movementVisibilityHandler);
 startButton.disabled=true;startButton.textContent='Cronômetro iniciado';if(!document.hidden)resume();
}
function movementVisibilityHandler(){if(!movementTimerContext)return;if(document.hidden)movementTimerContext.pause();else movementTimerContext.resume()}
async function completeMovementExercise(exercise,minimum,done,challenge){
 const elapsed=minimum;try{const result=await youthCall('movement_complete',{exercise_id:exercise.id,elapsed_seconds:elapsed});try{sessionStorage.removeItem('ipr-movement-'+exercise.id)}catch{}if(result.challenge_completed)alert('🏆 Você concluiu o desafio da semana e ganhou mais '+result.challenge_bonus+' XP!');await renderMovement();}catch(e){alert(e.message)}
}
async function appendMovementFeed(box){
 try{const data=await youthCall('movement_feed');if(!data.challenge)return;const section=el('section','panel movement-feed mural-movement-feed');section.append(el('h3','','💪 Movimento da galera'));if(!data.feed?.length)section.append(el('p','muted','As primeiras conquistas aparecerão aqui.'));else data.feed.slice(0,15).forEach(x=>section.append(el('p','movement-feed-item',x.name+' concluiu '+x.exercise+' 🏆')));box.prepend(section)}catch(e){console.warn('Movimento no mural',e)}
}


async function loadCommunityAdmin(){
 const pollsBox=$('youth-polls-admin-list'),questionsBox=$('youth-questions-admin-list');if(!pollsBox||!questionsBox)return;let reviewPending=0;
 const [{data:polls,error:pollError},{data:questions,error:questionError},{data:votes,error:voteError}]=await Promise.all([
  db.from('youth_polls').select('id,question,description,active,closes_at,created_at,youth_poll_options(id,label,position)').order('created_at',{ascending:false}).limit(40),
  db.from('youth_questions').select('id,category,message,status,response,created_at,replied_at,participants!inner(display_name)').order('created_at',{ascending:false}).limit(100),
  db.from('youth_poll_votes').select('poll_id,option_id,participant_id')
 ]);
 if(pollError||questionError||voteError){pollsBox.textContent='Não foi possível carregar a comunidade: '+(pollError||questionError||voteError).message;return}
 const voterIds=[...new Set((votes||[]).map(v=>v.participant_id).filter(Boolean))];
 let voterProfiles=[];
 if(voterIds.length){const {data,error}=await db.from('participants').select('id,display_name').in('id',voterIds);if(error){pollsBox.textContent='Não foi possível identificar os votos: '+error.message;return}voterProfiles=data||[]}
 const voterNames=new Map(voterProfiles.map(person=>[person.id,person.display_name||'Participante']));
 reviewPending+=(questions||[]).filter(q=>q.status==='open'||q.status==='in_progress').length;
 pollsBox.replaceChildren();
 if(!polls?.length)pollsBox.append(el('p','empty-state','Nenhuma enquete cadastrada.'));
 for(const poll of polls||[]){
  const card=el('article','community-admin-poll'),heading=el('strong','',poll.question),meta=el('small','',poll.active?'Publicada':'Encerrada / rascunho');
  const actions=el('div','session-actions'),toggle=btn(poll.active?'Encerrar':'Publicar',async()=>{const {error}=await db.from('youth_polls').update({active:!poll.active}).eq('id',poll.id);if(error)alert(error.message);else loadCommunityAdmin()},'secondary small-button');
  const remove=btn('Excluir',async()=>{if(!confirm('Excluir esta enquete e os votos?'))return;const {error}=await db.from('youth_polls').delete().eq('id',poll.id);if(error)alert(error.message);else loadCommunityAdmin()},'secondary small-button');
  actions.append(toggle,remove);card.append(heading,meta);
  (poll.youth_poll_options||[]).sort((a,b)=>a.position-b.position).forEach(option=>{
   const optionVotes=(votes||[]).filter(v=>v.option_id===option.id),total=optionVotes.length;
   card.append(el('p','community-poll-option',option.label+' · '+total+' voto(s)'));
   const names=optionVotes.map(v=>voterNames.get(v.participant_id)).filter(Boolean);
   if(names.length){const voters=el('small','community-poll-admin-voters','Quem votou: '+names.join(', '));card.append(voters)}
  });
  card.append(actions);pollsBox.append(card);
 }
 questionsBox.replaceChildren();
 if(!questions?.length)questionsBox.append(el('p','empty-state','Nenhuma mensagem recebida ainda.'));
 const categoryLabels={question:'Pergunta',prayer:'Pedido de oração',suggestion:'Sugestão',other:'Outro'};
 for(const q of questions||[]){
  const card=el('article','community-question-item'),top=el('div','community-question-top');
  top.append(el('strong','',q.participants?.display_name||'Participante'),el('small','',categoryLabels[q.category]||'Mensagem'));
  card.append(top,el('p','community-question-message',q.message),el('small','community-question-date',new Date(q.created_at).toLocaleString('pt-BR')));
  const response=el('textarea');response.rows=3;response.maxLength=2000;response.placeholder='Escreva uma resposta para o jovem…';response.value=q.response||'';
  const status=el('select');[['open','Aguardando'],['in_progress','Em acompanhamento'],['answered','Respondida'],['closed','Encerrada']].forEach(([v,l])=>status.add(new Option(l,v)));status.value=q.status;
  const save=btn('Salvar resposta',async()=>{save.disabled=true;try{const user=await currentUser(),text=response.value.trim();const patch={response:text||null,status:text?'answered':status.value,replied_by:text?user.id:null,replied_at:text?new Date().toISOString():null,updated_at:new Date().toISOString()};const {error}=await db.from('youth_questions').update(patch).eq('id',q.id);if(error)throw error;await loadCommunityAdmin()}catch(e){alert('Não foi possível salvar: '+e.message);save.disabled=false}},'primary small-button');
  const controls=el('div','community-question-controls');controls.append(status,save);card.append(response,controls);questionsBox.append(card);
 }
 const muralBox=$('youth-mural-admin-list');
 if(muralBox){
  const [{data:posts,error:postsError},{data:reports,error:reportsError}]=await Promise.all([
   db.from('youth_community_posts').select('id,participant_id,caption,image_path,created_at,hidden_at,participants!inner(display_name)').order('created_at',{ascending:false}).limit(100),
   db.from('youth_community_reports').select('id,post_id,reason,details,status,created_at').order('created_at',{ascending:false}).limit(200)
  ]);
  muralBox.replaceChildren();
  if(postsError||reportsError)muralBox.append(el('p','message','Não foi possível carregar a moderação do mural: '+(postsError||reportsError).message));
  else if(!posts?.length)muralBox.append(el('p','empty-state','Ainda não há publicações no mural.'));
  else for(const post of posts||[]){
   const row=el('article','community-admin-post'),{data:image}=await db.storage.from('youth-community-media').createSignedUrl(post.image_path,3600);
   if(image?.signedUrl){const img=el('img');img.src=image.signedUrl;img.alt='Foto publicada no mural';row.append(img)}
   const info=el('div');info.append(el('strong','',post.participants?.display_name||'Participante'),el('p','',post.caption||'Foto sem legenda'),el('small','',new Date(post.created_at).toLocaleString('pt-BR')));
   const postReports=(reports||[]).filter(x=>x.post_id===post.id);
   if(postReports.length){const reasons=postReports.map(x=>({inappropriate:'Conteúdo inadequado',bullying:'Ofensa ou intimidação',privacy:'Privacidade',spam:'Spam',other:'Outro'})[x.reason]||'Denúncia');info.append(el('p','message',postReports.length+' denúncia(s): '+[...new Set(reasons)].join(', ')))}
   const toggle=btn(post.hidden_at?'Restaurar publicação':'Ocultar publicação',async()=>{toggle.disabled=true;try{const user=await currentUser(),patch=post.hidden_at?{hidden_at:null,hidden_by:null}:{hidden_at:new Date().toISOString(),hidden_by:user.id};const {error}=await db.from('youth_community_posts').update(patch).eq('id',post.id);if(error)throw error;await loadCommunityAdmin()}catch(e){alert('Não foi possível atualizar: '+e.message);toggle.disabled=false}},post.hidden_at?'primary small-button':'secondary small-button');
   const actions=el('div','session-actions');actions.append(toggle);row.append(info,actions);if(post.hidden_at)row.classList.add('is-hidden');muralBox.append(row);
  }
 }
 const reflectionsBox=$('study-reflections-admin-list'),devotionalsBox=$('youth-devotionals-admin-list');
 if(reflectionsBox){
  const {data:reflections,error}=await db.from('study_reflections').select('id,reflection,status,awarded_points,created_at,participants!inner(display_name),study_sessions!inner(title,starts_at)').order('created_at',{ascending:false}).limit(100);
  reflectionsBox.replaceChildren();
  if(!error)reviewPending+=(reflections||[]).filter(x=>x.status==='pending'||x.status==='needs_revision').length;
  if(error)reflectionsBox.append(el('p','message','Não foi possível carregar reflexões: '+error.message));
  else if(!reflections?.length)reflectionsBox.append(el('p','empty-state','Nenhuma reflexão enviada ainda.'));
  else for(const item of reflections){
   const card=el('article','engagement-review-card'),head=el('div','engagement-review-head');
   head.append(el('strong','',item.participants?.display_name||'Participante'),el('span','engagement-status status-'+item.status,item.status==='approved'?'Aprovada':item.status==='needs_revision'?'Precisa ajustar':'Aguardando'));
   card.append(head,el('small','muted',(item.study_sessions?.title||'Estudo')+' • '+new Date(item.study_sessions?.starts_at).toLocaleDateString('pt-BR')),el('p','',item.reflection));
   if(item.status==='pending'||item.status==='needs_revision'){
    const actions=el('div','session-actions');
    actions.append(btn('Aprovar e dar '+(item.awarded_points||10)+' XP',async()=>{try{const user=await currentUser(),{error}=await db.from('study_reflections').update({status:'approved',reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',item.id);if(error)throw error;await loadCommunityAdmin()}catch(e){alert('Não foi possível aprovar: '+e.message)}},'primary small-button'));
    actions.append(btn('Pedir ajuste',async()=>{const {error}=await db.from('study_reflections').update({status:'needs_revision'}).eq('id',item.id);if(error)alert(error.message);else loadCommunityAdmin()},'secondary small-button'));card.append(actions);
   }else card.append(el('small','muted','Pontuação registrada: '+item.awarded_points+' XP'));
   reflectionsBox.append(card);
  }
 }
 if(devotionalsBox){
  const {data:devos,error}=await db.from('youth_devotionals').select('id,title,scripture_reference,body,status,created_at,participants!inner(display_name)').order('created_at',{ascending:false}).limit(100);
  devotionalsBox.replaceChildren();
  if(!error)reviewPending+=(devos||[]).filter(x=>x.status==='pending'||x.status==='needs_revision').length;
  if(error)devotionalsBox.append(el('p','message','Não foi possível carregar devocionais: '+error.message));
  else if(!devos?.length)devotionalsBox.append(el('p','empty-state','Ainda não há devocionais enviados.'));
  else for(const item of devos){
   const card=el('article','engagement-review-card'),head=el('div','engagement-review-head');
   head.append(el('strong','',item.title),el('span','engagement-status status-'+item.status,item.status==='published'?'Publicado':item.status==='needs_revision'?'Precisa ajustar':'Aguardando'));
   card.append(head,el('small','muted',(item.participants?.display_name||'Jovem')+' • '+item.scripture_reference),el('p','',item.body));
   if(item.status==='pending'||item.status==='needs_revision'){
    const actions=el('div','session-actions');
    actions.append(btn('Aprovar para o mural',async()=>{try{const user=await currentUser(),{error}=await db.from('youth_devotionals').update({status:'published',reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',item.id);if(error)throw error;await loadCommunityAdmin()}catch(e){alert('Não foi possível aprovar: '+e.message)}},'primary small-button'));
    actions.append(btn('Pedir ajuste',async()=>{const {error}=await db.from('youth_devotionals').update({status:'needs_revision'}).eq('id',item.id);if(error)alert(error.message);else loadCommunityAdmin()},'secondary small-button'));card.append(actions);
   }else{
    const feature=btn('Sortear para esta semana',async()=>{try{const user=await currentUser(),now=new Date(),day=(now.getDay()+6)%7;now.setDate(now.getDate()-day);const week=now.toLocaleDateString('en-CA');const {error}=await db.from('youth_weekly_devotional').upsert({week_start:week,devotional_id:item.id,picked_by:user.id},{onConflict:'week_start'});if(error)throw error;feature.textContent='Escolhido desta semana ✓';feature.disabled=true}catch(e){alert('Não foi possível escolher: '+e.message)}},'secondary small-button');card.append(feature);
   }
   devotionalsBox.append(card);
  }
 }
 const badge=$('admin-community-pending-count'),quickBadge=$('admin-quick-community-count'),reviewLabel=$('admin-review-pending-count');if(badge){badge.textContent=String(reviewPending);badge.hidden=reviewPending===0}if(quickBadge){quickBadge.textContent=String(reviewPending);quickBadge.hidden=reviewPending===0}const fabBadge=$('admin-fab-community-count');if(fabBadge){fabBadge.textContent=String(reviewPending);fabBadge.hidden=reviewPending===0}if(reviewLabel)reviewLabel.textContent=reviewPending?reviewPending+' aguardando revisão':'Nenhuma pendência agora';
}
$('youth-poll-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),options=[...form.querySelectorAll('.youth-poll-option-input')].map(x=>x.value.trim()).filter(Boolean);
 if(options.length<2)return msg('youth-poll-message','Informe pelo menos duas opções.');
 if(new Set(options.map(x=>x.toLocaleLowerCase('pt-BR'))).size!==options.length)return msg('youth-poll-message','As opções precisam ser diferentes.');
 button.disabled=true;
 try{
  const user=await currentUser(),closes=$('youth-poll-closes').value;
  const {data:poll,error}=await db.from('youth_polls').insert({question:$('youth-poll-question').value.trim(),description:$('youth-poll-description').value.trim()||null,active:true,closes_at:closes?new Date(closes).toISOString():null,created_by:user.id}).select('id').single();
  if(error)throw error;
  const {error:optionError}=await db.from('youth_poll_options').insert(options.map((label,position)=>({poll_id:poll.id,label,position})));
  if(optionError){await db.from('youth_polls').delete().eq('id',poll.id);throw optionError}
  msg('youth-poll-message','Enquete publicada.');form.reset();await loadCommunityAdmin();
 }catch(error){msg('youth-poll-message','Não foi possível publicar: '+error.message)}finally{button.disabled=false}
});

async function showSection(name){
 const isOverview=name==='overview';
 const adminHeading=document.querySelector('#dashboard-view>.dashboard-heading');if(adminHeading)adminHeading.classList.toggle('admin-context-compact',!isOverview);
 const backOverview=$('admin-back-overview');if(backOverview)backOverview.hidden=false;const returnOverview=$('admin-return-overview');if(returnOverview)returnOverview.hidden=isOverview;
 const fabMenu=$('admin-fab-menu');if(fabMenu)fabMenu.hidden=true;if(backOverview)backOverview.setAttribute('aria-expanded','false');
 const topStats=$('admin-top-stats');if(topStats)topStats.hidden=!isOverview;
 document.querySelectorAll('.admin-quick-access,.admin-all-tools,#admin-participant-card').forEach(el=>el.hidden=!isOverview);
 document.querySelectorAll('.admin-section').forEach(s=>s.hidden=s.id!==name+'-section');
 document.querySelectorAll('.nav-tab[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 if(name==='overview')await dashboard();
 if(name==='pastoral'){if(!['admin','leader'].includes(state.staff?.role))throw new Error('Acompanhamento disponível apenas para administradores e líderes.');await loadPastoralDashboard();}
 if(name==='participants'){await loadGroups();await Promise.all([loadParticipants(),loadGamificationSettings()])}
 if(name==='communication'){await loadGroups();await Promise.all([loadSessions(),loadAttendanceHistory(),loadTargets(),loadAnnouncements(),loadCalendar()])}
 if(name==='spiritual'){showGrowthTab('library');await Promise.all([loadSpiritual(),loadDailyContentSettings()])}
 if(name==='movement')await loadMovementAdmin();
 if(name==='community')await loadCommunityAdmin();
 if(name==='contacts')await loadContacts();
 if(name==='administrators'){if(!state.isOwner)throw new Error('Acesso restrito ao administrador principal.');await loadAdministrators()}
}
async function showAdminStatPreview(kind,card){
 const panel=$('admin-stat-preview'),title=$('admin-stat-preview-title'),list=$('admin-stat-preview-list'),action=$('admin-stat-preview-action');
 if(!panel||!list||!title)return;
 if(panel.dataset.kind===kind&&!panel.hidden){panel.hidden=true;panel.dataset.kind='';card?.setAttribute('aria-expanded','false');return}
 document.querySelectorAll('[data-admin-stat]').forEach(c=>c.setAttribute('aria-expanded',String(c===card)));
 panel.hidden=false;panel.dataset.kind=kind;list.replaceChildren();title.textContent=kind==='participants'?'Pessoas cadastradas':kind==='children'?'Crianças cadastradas':kind==='youth'?'Jovens cadastrados':'Próximos encontros';
 list.append(el('p','muted','Carregando…'));
 action.hidden=false;action.textContent=kind==='sessions'?'Abrir agenda →':'Abrir lista completa →';
 try{
  let rows=[];
  if(kind==='sessions'){
   const {data,error}=await db.from('study_sessions').select('id,title,starts_at,location').eq('status','scheduled').gte('starts_at',new Date().toISOString()).order('starts_at');
   if(error)throw error;
   rows=(data||[]).map(x=>({name:x.title,detail:fmt(x.starts_at)+(x.location?' · '+x.location:'')}));
  }else{
   let query=db.from('participants').select('id,display_name,participant_type').eq('active',true).order('display_name');
   if(kind==='children')query=query.eq('participant_type','child');
   if(kind==='youth')query=query.eq('participant_type','youth');
   const {data,error}=await query;if(error)throw error;
   rows=(data||[]).map(x=>({name:x.display_name,detail:x.participant_type==='child'?'Criança':'Jovem'}));
  }
  list.replaceChildren();
  if(!rows.length){list.append(el('p','muted',kind==='sessions'?'Nenhum encontro futuro agendado.':'Nenhum cadastro encontrado.'))}
  rows.forEach(row=>{const itemRow=el('div','admin-stat-preview-row');itemRow.append(el('strong','',row.name||'Sem título'),el('small','',row.detail));list.append(itemRow)});
  
 }catch(error){list.replaceChildren(el('p','message','Não foi possível carregar: '+error.message))}
 panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}
document.querySelectorAll('[data-admin-stat]').forEach(card=>{
 const open=()=>showAdminStatPreview(card.dataset.adminStat,card).catch(error=>console.error('Não foi possível abrir a prévia',error));
 card.addEventListener('click',open);card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}});
});
$('admin-stat-preview-close')?.addEventListener('click',()=>{$('admin-stat-preview').hidden=true;document.querySelectorAll('[data-admin-stat]').forEach(c=>c.setAttribute('aria-expanded','false'))});
$('admin-stat-preview-action')?.addEventListener('click',()=>{const kind=$('admin-stat-preview')?.dataset.kind;if(kind==='sessions')showSection('communication').catch(console.error);else{participantListFilter=kind==='children'?'child':kind==='youth'?'youth':'all';showSection('participants').catch(console.error)}});
async function loadGamificationSettings(){
 const box=$('gamification-settings-list');if(!box)return;
 const {data,error}=await db.from('gamification_settings').select('activity_key,label,points,minimum_seconds,enabled').order('activity_key');
 if(error){box.textContent='Não foi possível carregar as regras: '+error.message;return}
 box.replaceChildren();
 if(!data?.length){box.append(el('p','helper-note','Nenhuma regra de pontuação cadastrada ainda.'));return}
 data.forEach(rule=>{
  const key=(rule.activity_key+' '+rule.label).toLowerCase();
  const symbol=/presen|encontro|chamada/.test(key)?'✦':/devoc|oração|oracao/.test(key)?'♡':/leitura|bíblia|biblia/.test(key)?'▤':/reflex|estudo/.test(key)?'✎':/comun|mural|coment/.test(key)?'☷':'★';
  const row=el('article','gamification-rule-row');
  const head=el('div','gamification-rule-head'),mark=el('span','gamification-rule-icon',symbol),copy=el('div','gamification-rule-title');
  const name=el('strong','',rule.label),hint=el('small','','Defina quanto vale esta atividade');
  copy.append(name,hint);head.append(mark,copy);
  const pointsField=el('label','gamification-field gamification-points-field','Pontos por atividade');
  const points=el('input');points.type='number';points.min='0';points.max='1000';points.value=rule.points;points.inputMode='numeric';
  const pointsSuffix=el('span','gamification-input-suffix','XP');pointsField.append(points,pointsSuffix);
  const secondsField=el('label','gamification-field','Tempo mínimo');
  const seconds=el('input');seconds.type='number';seconds.min='0';seconds.max='86400';seconds.value=rule.minimum_seconds;seconds.inputMode='numeric';
  const secondsHint=el('small','gamification-field-hint','0 = sem tempo mínimo');secondsField.append(seconds,secondsHint);
  const controls=el('div','gamification-rule-controls');
  const enabledLabel=el('label','gamification-enabled');const enabled=el('input');enabled.type='checkbox';enabled.checked=rule.enabled;
  const stateText=el('span','',rule.enabled?'Atividade ativa':'Pontuação pausada');enabledLabel.append(enabled,stateText);
  const save=btn('Salvar alterações',async()=>{
   const p=Number(points.value),s=Number(seconds.value);
   if(!Number.isInteger(p)||p<0||p>1000||!Number.isInteger(s)||s<0||s>86400)return alert('Informe pontos de 0 a 1000 e tempo de 0 a 86400 segundos.');
   save.disabled=true;save.textContent='Salvando…';
   try{
    const {error}=await db.from('gamification_settings').update({points:p,minimum_seconds:s,enabled:enabled.checked,updated_at:new Date().toISOString()}).eq('activity_key',rule.activity_key);
    if(error)throw error;
    rule.points=p;rule.minimum_seconds=s;rule.enabled=enabled.checked;
    row.classList.toggle('is-disabled',!enabled.checked);
    stateText.textContent=enabled.checked?'Atividade ativa':'Pontuação pausada';
    save.textContent='✓ Salvo';setTimeout(()=>{save.textContent='Salvar alterações';save.disabled=false},1400);
   }catch(e){alert('Não foi possível salvar: '+e.message);save.textContent='Tentar novamente';save.disabled=false}
  },'secondary small-button');
  enabled.addEventListener('change',()=>{stateText.textContent=enabled.checked?'Atividade ativa':'Pontuação pausada';row.classList.toggle('is-disabled',!enabled.checked)});
  controls.append(enabledLabel,save);
  row.classList.toggle('is-disabled',!rule.enabled);
  row.append(head,pointsField,secondsField,controls);box.append(row);
 });
}
async function loadDailyContentSettings(){
 const time=$('daily-content-time'),enabled=$('daily-content-enabled');if(!time||!enabled)return;
 const {data,error}=await db.from('daily_content_settings').select('enabled,send_time').eq('id',true).single();
 if(error){msg('daily-content-settings-message','Não foi possível carregar o horário: '+error.message);return}
 time.value=String(data.send_time||'18:00').slice(0,5);enabled.checked=data.enabled!==false;
}
$('save-daily-content-settings')?.addEventListener('click',async()=>{
 const time=$('daily-content-time')?.value,enabled=$('daily-content-enabled')?.checked;
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return msg('daily-content-settings-message','Escolha um horário válido.');
 const button=$('save-daily-content-settings');button.disabled=true;
 try{const {error}=await db.from('daily_content_settings').update({enabled,send_time:time+':00',updated_at:new Date().toISOString()}).eq('id',true);if(error)throw error;msg('daily-content-settings-message','Horário salvo. O envio seguirá essa programação automaticamente.')}catch(e){msg('daily-content-settings-message','Não foi possível salvar: '+e.message)}finally{button.disabled=false}
});
async function loadParticipants(){const {data,error}=await db.from('participants').select('id,display_name,guardian_name,guardian_contact,active,participant_type,auth_user_id,birth_date,birth_date_self_reported,notifications_enabled').eq('active',true).order('display_name').limit(500);if(error)throw error;const people=data.filter(p=>(participantListFilter==='all'||p.participant_type===participantListFilter)&&String(p.display_name||'').toLocaleLowerCase('pt-BR').includes(participantSearchTerm.toLocaleLowerCase('pt-BR'))),ids=people.map(p=>p.id),[{data:links,error:le},{data:codes,error:ce}]=await Promise.all([db.from('participant_groups').select('participant_id,group_id'),ids.length?db.from('participant_access_codes').select('participant_id,active').in('participant_id',ids).eq('active',true):Promise.resolve({data:[],error:null})]);if(le||ce)throw le||ce;const names=new Map(state.groups.map(g=>[g.id,g.name])),codeIds=new Set((codes||[]).map(x=>x.participant_id)),box=$('participants-list');box.replaceChildren();const filterBar=$('participants-filter-toolbar');if(filterBar){filterBar.querySelectorAll('[data-participant-filter]').forEach(button=>{button.classList.toggle('active',button.dataset.participantFilter===participantListFilter);button.onclick=()=>{participantListFilter=button.dataset.participantFilter;loadParticipants().catch(error=>console.error('Falha ao filtrar participantes',error))}})}if(!people.length){box.textContent=participantListFilter==='all'?'Nenhuma pessoa cadastrada ainda.':'Nenhuma pessoa encontrada neste filtro.';return}people.forEach(p=>{const assigned=(links||[]).filter(x=>x.participant_id===p.id).map(x=>x.group_id),funcs=assigned.map(id=>names.get(id)).filter(Boolean),meta=[p.participant_type==='child'?'Criança':'Jovem',funcs.length?'Funções: '+funcs.join(', '):'Sem função definida',codeIds.has(p.id)?'Com acesso ao app':'Sem acesso ao app',p.guardian_name?'Responsável: '+p.guardian_name:'',p.birth_date?'Aniversário: '+formatBirthday(p.birth_date):''].filter(Boolean).join(' · '),actions=[],panel=el('div','participant-inline-panel');panel.hidden=true;const checks=el('div','activity-check-grid');renderGroupPicker(checks,assigned);const save=btn('Salvar funções',async()=>{save.disabled=true;try{const selected=selectedGroupIds(checks),{error:de}=await db.from('participant_groups').delete().eq('participant_id',p.id);if(de)throw de;if(selected.length){const {error}=await db.from('participant_groups').insert(selected.map(group_id=>({participant_id:p.id,group_id})));if(error)throw error}await loadParticipants();await loadGroups()}catch(e){alert(e.message);save.disabled=false}},'primary small-button');panel.append(el('strong','','Perfil • dados e funções'));const nameWrap=el('div','participant-birthday-editor'),nameLabel=el('label','','Nome completo'),nameInput=el('input');nameInput.type='text';nameInput.maxLength=120;nameInput.value=p.display_name;nameLabel.append(nameInput);const saveName=btn('Salvar nome',async()=>{const value=nameInput.value.trim();if(!value)return alert('O nome não pode ficar vazio.');saveName.disabled=true;try{const {error}=await db.from('participants').update({display_name:value}).eq('id',p.id);if(error)throw error;await loadParticipants()}catch(e){alert('Não foi possível salvar o nome: '+e.message);saveName.disabled=false}},'secondary small-button');nameWrap.append(nameLabel,saveName);panel.append(nameWrap);
const birthdayWrap=el('div','participant-birthday-editor'),birthdayLabel=el('label','','Aniversário'),birthdayInput=el('input');
birthdayInput.type='date';birthdayInput.value=p.birth_date||'';birthdayLabel.append(birthdayInput);
const saveBirthday=btn('Salvar aniversário',async()=>{saveBirthday.disabled=true;try{const {error}=await db.from('participants').update({birth_date:birthdayInput.value||null,birth_date_self_reported:false}).eq('id',p.id);if(error)throw error;await loadParticipants()}catch(e){alert('Não foi possível salvar o aniversário: '+e.message);saveBirthday.disabled=false}},'secondary small-button');
birthdayWrap.append(birthdayLabel,saveBirthday,el('p','helper-note','A data também pode ser atualizada pelo próprio jovem no perfil dele.'));
panel.append(birthdayWrap,el('strong','','Funções da igreja'),checks,save);
const codePanel=el('div','participant-code-inline');codePanel.hidden=true;const codeValue=el('strong','participant-code-value',''),codeText=el('span','muted','Código de acesso: ');codeText.append(codeValue);codePanel.append(codeText,btn('Copiar código',()=>navigator.clipboard.writeText(codeValue.textContent).then(()=>msg('participant-message','Código copiado.')),'secondary small-button'));panel.append(btn('Gerar novo código',async()=>{if(codeIds.has(p.id)&&!confirm('Gerar outro código? O código anterior deixará de funcionar.'))return;try{const {data,error}=await db.functions.invoke('manage-participants',{body:{participant_id:p.id}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Não foi possível gerar o código.');codeIds.add(p.id);codeValue.textContent=data.code;codePanel.hidden=false;msg('participant-message','Novo código gerado. Entregue-o diretamente ao participante.')}catch(e){alert('Falha ao gerar código: '+e.message)}},'secondary small-button'));const shareBtn=btn('Compartilhar acesso ↗',async()=>{shareBtn.disabled=true;try{await shareParticipantInvite(p,codeIds.has(p.id));if(!codeIds.has(p.id))codeIds.add(p.id)}catch(e){alert('Não foi possível preparar o convite: '+e.message)}finally{shareBtn.disabled=false}},'secondary small-button participant-share-action');actions.push(btn('Funções / perfil',()=>panel.hidden=!panel.hidden,'secondary small-button'),shareBtn,btn(codeIds.has(p.id)?'Ver código de acesso':'Gerar código de acesso',async()=>{const cb=actions[1];if(cb?.textContent==='Ocultar código'){codePanel.hidden=true;cb.textContent=codeIds.has(p.id)?'Ver código de acesso':'Gerar código de acesso';return}if(cb){cb.disabled=true;cb.textContent='Consultando…'}try{let res;if(codeIds.has(p.id)){const {data,error}=await db.functions.invoke('manage-participants',{body:{participant_id:p.id,action:'view'}});if(error)throw error;if(data?.needs_reset){if(!confirm('Código antigo irrecuperável. Gerar outro?')){if(cb)cb.textContent='Ver código de acesso';return}res=await db.functions.invoke('manage-participants',{body:{participant_id:p.id}})}else res={data,error:null}}else res=await db.functions.invoke('manage-participants',{body:{participant_id:p.id}});if(res.error)throw res.error;if(!res.data?.success)throw new Error(res.data?.error||'Não foi possível gerar o código.');codeIds.add(p.id);codeValue.textContent=res.data.code;codePanel.hidden=false;if(cb)cb.textContent='Ocultar código'}catch(e){let detail=e.message;try{const payload=await e.context?.json();if(payload?.missing?.length)detail+=' Configuração ausente: '+payload.missing.join(', ');else if(payload?.error)detail=payload.error}catch{}alert('Não foi possível consultar o código: '+detail);if(cb)cb.textContent=codeIds.has(p.id)?'Ver código de acesso':'Gerar código de acesso'}finally{if(cb)cb.disabled=false}},'primary small-button access-code-action'));const row=el('details','participant-card participant-compact-row'),summary=el('summary','participant-compact-summary'),person=el('span','participant-compact-person'),name=el('strong','',p.display_name),metaText=el('small','',meta),actionArea=el('div','participant-card-actions');person.append(name,metaText);summary.append(person,el('span','participant-expand-mark','＋'));row.append(summary);actions.forEach(button=>actionArea.append(button));row.append(actionArea,panel,codePanel);box.append(row)})}
function calendarDateKey(date){const d=new Date(date);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function renderCalendarGrid(){
 const grid=$('youth-calendar-grid');if(!grid)return;grid.replaceChildren();
 const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth(),first=new Date(year,month,1),days=new Date(year,month+1,0).getDate(),today=calendarDateKey(new Date());
 for(let i=0;i<first.getDay();i++){const blank=el('span','calendar-day-spacer');grid.append(blank)}
 for(let day=1;day<=days;day++){
  const date=new Date(year,month,day),key=calendarDateKey(date),hasEvents=calendarSessions.some(s=>calendarDateKey(s.starts_at)===key),cell=el('button','calendar-day'+(key===selectedCalendarDate?' selected':'')+(key===today?' today':'')+(hasEvents?' has-events':''),String(day));cell.type='button';cell.setAttribute('aria-label',date.toLocaleDateString('pt-BR',{dateStyle:'full'})+(hasEvents?', tem encontro agendado':''));cell.addEventListener('click',()=>{selectedCalendarDate=key;renderCalendarGrid();renderCalendarDay()});if(hasEvents)cell.append(el('span','calendar-day-dot'));grid.append(cell)
 }
}
function renderCalendarDay(){
 const box=$('youth-calendar-day-list'),label=$('youth-calendar-selected-date');if(!box||!label)return;
 const date=new Date(selectedCalendarDate+'T12:00:00');label.textContent=date.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const sessions=calendarSessions.filter(s=>calendarDateKey(s.starts_at)===selectedCalendarDate).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));box.replaceChildren();
 if(!sessions.length){box.append(el('p','empty-state','Nenhum encontro cadastrado para esta data.'));return}
 sessions.forEach(s=>{
  const card=el('article','calendar-event-card'),info=el('div','calendar-event-info'),time=el('strong','',new Date(s.starts_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})),title=el('span','',s.title),meta=el('small','',(s.location||'Local a confirmar')+(s.audience==='targeted'?' · Público selecionado':s.group_id?' · Função específica':' · Todos os participantes'));
  info.append(time,title,meta);
  const isFocused=calendarFocusSessionId===s.id;
  if(isFocused){card.classList.add('calendar-event-focused');card.dataset.sessionId=s.id}
  let focusView=null;
  const tally=calendarAttendance.get(s.id)||{present:0,absent:0,justified:0,total:0};
  const attendanceText=tally.total?('Chamada lançada · 🙋 '+tally.present+' presentes · ✖ '+tally.absent+' ausentes'+(tally.justified?' · 🟡 '+tally.justified+' justificadas':'')):'Chamada ainda não realizada';
  info.append(el('small',tally.total?'calendar-attendance-done':'calendar-attendance-pending',attendanceText));
  const actions=el('div','calendar-event-actions'),call=btn(tally.total?'Editar chamada':'Fazer chamada',()=>openAttendance(s),'primary small-button');actions.append(call);
  if(tally.total){const view=btn('Ver chamada',async()=>{const panel=card.querySelector('.calendar-attendance-details');if(panel){panel.remove();view.textContent='Ver chamada';return}view.disabled=true;view.textContent='Carregando…';try{const {data,error}=await db.from('attendance_records').select('participant_id,status,participants(display_name)').eq('session_id',s.id).order('recorded_at');if(error)throw error;const detail=el('div','calendar-attendance-details'),counts={present:0,absent:0,justified:0};(data||[]).forEach(r=>{if(Object.prototype.hasOwnProperty.call(counts,r.status))counts[r.status]++;const row=el('div','calendar-attendance-person'),statusText=r.status==='present'?'🙋 Presente':r.status==='absent'?'✖ Ausente':r.status==='justified'?'🟡 Justificada':'—';row.dataset.participantId=r.participant_id;if(calendarFocusParticipantId===r.participant_id)row.classList.add('calendar-person-focused');row.append(el('strong','',r.participants?.display_name||'Participante'),el('span','',statusText));detail.append(row)});detail.prepend(el('p','calendar-attendance-summary','🙋 '+counts.present+' presentes · ✖ '+counts.absent+' ausentes · 🟡 '+counts.justified+' justificadas'));card.append(detail);view.textContent='Ocultar chamada';if(calendarFocusParticipantId){const target=detail.querySelector('[data-participant-id="'+calendarFocusParticipantId+'"]');if(target){target.classList.add('calendar-person-focused');target.scrollIntoView({behavior:'smooth',block:'center'})}calendarFocusParticipantId=null}}catch(error){alert('Não foi possível consultar a chamada: '+error.message)}finally{view.disabled=false}},'secondary small-button');actions.append(view);if(isFocused)focusView=view}
  card.append(info,actions);box.append(card);
  if(isFocused){card.scrollIntoView({behavior:'smooth',block:'center'});if(focusView)focusView.click();calendarFocusSessionId=null}
 })
}
async function loadCalendar(){
 const grid=$('youth-calendar-grid');if(!grid)return;
 const start=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1),end=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);
 const {data,error}=await db.from('study_sessions').select('id,title,description,starts_at,status,group_id,series_id,audience,location,recurrence_key,announcement_id').gte('starts_at',start.toISOString()).lt('starts_at',end.toISOString()).neq('status','cancelled').order('starts_at').limit(300);
 if(error)throw error;calendarSessions=data||[];calendarAttendance=new Map();
 const sessionIds=calendarSessions.map(x=>x.id);
 if(sessionIds.length){
  const {data:attendance,error:attendanceError}=await db.from('attendance_records').select('session_id,status').in('session_id',sessionIds);
  if(attendanceError)throw attendanceError;
  (attendance||[]).forEach(r=>{if(!calendarAttendance.has(r.session_id))calendarAttendance.set(r.session_id,{present:0,absent:0,justified:0,total:0});const item=calendarAttendance.get(r.session_id);if(Object.prototype.hasOwnProperty.call(item,r.status))item[r.status]++;item.total++});
 }
 $('youth-calendar-month').textContent=start.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
 if(!calendarSessions.some(s=>calendarDateKey(s.starts_at)===selectedCalendarDate))selectedCalendarDate=calendarDateKey(new Date(Math.max(start.getTime(),Math.min(Date.now(),end.getTime()-86400000))));
 renderCalendarGrid();renderCalendarDay()
}
async function loadSessions(){const {data:sessions,error}=await db.from('study_sessions').select('id,title,description,starts_at,status,group_id,series_id,audience,location,recurrence_key,announcement_id').gte('starts_at',new Date().toISOString()).eq('status','scheduled').order('starts_at').limit(150);if(error)throw error;const box=$('sessions-list');box.replaceChildren();if(!sessions.length)box.textContent='Nenhum encontro na agenda.';sessions.forEach(s=>item(box,s.title,fmt(s.starts_at)+' · '+(s.location||'Local a confirmar')+' · '+(s.audience==='targeted'?'Público selecionado':s.group_id?'Função específica':'Todos')+(s.recurrence_key||s.series_id?' · Repetição':''),[btn('Chamada',()=>openAttendance(s),'primary small-button'),btn(s.recurrence_key||s.series_id?'Encerrar repetição':'Cancelar encontro',async()=>{if(!confirm(s.recurrence_key||s.series_id?'Encerrar todas as próximas datas desta repetição?':'Cancelar este encontro?'))return;let result;if(s.announcement_id)result=await db.from('study_sessions').update({status:'cancelled'}).eq('announcement_id',s.announcement_id);else if(s.series_id)result=await db.rpc('stop_recurring_study_session',{p_series_id:s.series_id});else if(s.recurrence_key)result=await db.from('study_sessions').update({status:'cancelled'}).eq('recurrence_key',s.recurrence_key);else result=await db.from('study_sessions').update({status:'cancelled'}).eq('id',s.id);if(result.error)return alert(result.error.message);await loadSessions()},'secondary small-button')]))}
async function openAttendance(s){state.attendance=s;$('attendance-panel').hidden=false;$('attendance-title').textContent='Chamada: '+s.title;$('attendance-meta').textContent=fmt(s.starts_at)+(s.location?' · '+s.location:'');const [p,r,l,sg,sp]=await Promise.all([db.from('participants').select('id,display_name,participant_type').eq('active',true).order('display_name'),db.from('attendance_records').select('participant_id,status').eq('session_id',s.id),db.from('participant_groups').select('participant_id,group_id'),db.from('study_session_group_targets').select('group_id').eq('session_id',s.id),db.from('study_session_participant_targets').select('participant_id').eq('session_id',s.id)]);if(p.error||r.error||l.error||sg.error||sp.error)throw p.error||r.error||l.error||sg.error||sp.error;let ids;if(s.audience==='targeted'){const gs=(sg.data||[]).map(x=>x.group_id);ids=new Set([...(sp.data||[]).map(x=>x.participant_id),...l.data.filter(x=>gs.includes(x.group_id)).map(x=>x.participant_id)])}else if(s.group_id)ids=new Set(l.data.filter(x=>x.group_id===s.group_id).map(x=>x.participant_id));else ids=new Set(p.data.map(x=>x.id));const people=p.data.filter(x=>ids.has(x.id)),prev=new Map(r.data.map(x=>[x.participant_id,x.status])),box=$('attendance-list');box.replaceChildren();if(!people.length){box.textContent='Nenhum participante selecionado para esta chamada.';return}people.forEach(person=>{const isChild=person.participant_type==='child',row=el('div','attendance-row'+(isChild?' attendance-child-row':' attendance-youth-row')),name=el('strong','',person.display_name),sel=el('select');sel.dataset.pid=person.id;[['present','Presente'],['absent','Ausente'],['justified','Justificada']].forEach(([v,l])=>sel.add(new Option(l,v)));sel.value=prev.get(person.id)||'present';sel.addEventListener('change',attendanceSummary);row.append(name,el('span','attendance-type-tag',isChild?'🧒 Criança':'🧑 Jovem'),sel);box.append(row)});attendanceSummary();$('attendance-message').textContent=''}
function attendanceSummary(){const c={present:0,absent:0,justified:0};document.querySelectorAll('#attendance-list select').forEach(s=>c[s.value]++);$('attendance-summary').textContent='Presentes: '+c.present+' · Ausentes: '+c.absent+' · Justificadas: '+c.justified}
async function loadAttendanceHistory(){
 const {data,error}=await db.from('attendance_records').select('participant_id,status,recorded_at,participants(display_name,participant_type),study_sessions(title,starts_at)').order('recorded_at',{ascending:false}).limit(2000);if(error)throw error;
 const stats=new Map();(data||[]).forEach(r=>{if(!stats.has(r.participant_id))stats.set(r.participant_id,{name:r.participants?.display_name||'Participante',participant_type:r.participants?.participant_type||'youth',present:0,absent:0,justified:0,records:[]});const x=stats.get(r.participant_id);x[r.status]=(x[r.status]||0)+1;x.records.push(r)});
 const box=$('attendance-history-list');box.replaceChildren();if(!stats.size){box.textContent='Os registros de cada estudo aparecerão aqui depois da primeira chamada.';return}
 [...stats.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).forEach(x=>{
  const details=el('details','attendance-person-history '+(x.participant_type==='child'?'attendance-child-history':'attendance-youth-history')),summary=el('summary',''),totals=el('span','attendance-person-totals','Presenças '+x.present+' · Ausências '+x.absent+' · Justificadas '+x.justified);
  summary.append(el('strong','',x.name),totals);details.append(summary);const rows=el('div','attendance-person-sessions');
  x.records.forEach(r=>{const session=r.study_sessions||{},date=new Date(session.starts_at||r.recorded_at),status=r.status==='present'?'Presente':r.status==='absent'?'Ausente':'Justificada',line=el('div','attendance-person-session');line.append(el('strong','',session.title||'Encontro'),el('span','',date.toLocaleDateString('pt-BR')+' · '+status));rows.append(line)});
  details.append(rows);box.append(details);
 });
}


function exportPastoralMonthlyReport(){
 const report=$('pastoral-monthly-content'),month=$('pastoral-report-month')?.value;
 if(!report||!month)return alert('Selecione um mês e aguarde o relatório carregar.');
 const [year,monthNumber]=month.split('-').map(Number),monthName=new Date(year,monthNumber-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
 const popup=window.open('','_blank');
 if(!popup)return alert('O navegador bloqueou a janela do relatório. Permita pop-ups para este site e tente novamente.');
 const reportHtml=report.innerHTML;
 popup.document.open();
 popup.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório mensal - '+monthName+'</title><style>'+
 '*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#292333;margin:0;padding:32px;background:#fff}.page{max-width:900px;margin:0 auto}.brand{border-bottom:3px solid #28618d;padding-bottom:14px;margin-bottom:22px}.brand strong{font-size:20px;color:#173c5b}.brand p{margin:5px 0 0;color:#667085;font-size:12px}.heading{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:20px}.heading h1{font-size:22px;margin:0 0 5px}.heading p{font-size:13px;color:#667085;margin:0;text-transform:capitalize}.generated{font-size:10px;color:#667085;text-align:right}.pastoral-report-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.pastoral-report-metric{border:1px solid #ddd6e5;border-radius:9px;padding:13px;background:#faf8fc}.pastoral-report-metric span,.pastoral-report-metric small{display:block;font-size:10px;color:#625b6b}.pastoral-report-metric strong{display:block;font-size:24px;margin:7px 0;color:#38264d}.pastoral-report-trend{margin:18px 0;padding:13px;border:1px solid #ddd6e5;border-radius:9px;background:#fff}.pastoral-report-trend>strong{display:block;font-size:13px;color:#38264d}.pastoral-report-trend-note{margin:5px 0 12px;font-size:10px;color:#625b6b}.pastoral-report-trend-rows{display:grid;gap:9px}.pastoral-report-trend-row{display:grid;grid-template-columns:76px minmax(50px,1fr) 78px;align-items:center;gap:9px}.pastoral-report-trend-label{font-size:10px;color:#625b6b;text-transform:capitalize}.pastoral-report-trend-track{height:11px;border-radius:20px;background:#eee9f3;overflow:hidden}.pastoral-report-trend-bar{height:100%;border-radius:20px;background:#397e9f}.pastoral-report-trend-value{font-size:11px;text-align:right;color:#38264d}.pastoral-report-trend-row.is-empty .pastoral-report-trend-track{background:repeating-linear-gradient(135deg,#eee9f3,#eee9f3 4px,#fff 4px,#fff 8px)}.pastoral-report-comparison{margin:18px 0;padding:13px;border:1px solid #ddd6e5;border-radius:9px;background:#faf8fc}.pastoral-report-comparison>strong{display:block;font-size:13px;margin-bottom:9px;text-transform:capitalize}.pastoral-report-comparison-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:9px}.pastoral-report-comparison-card{padding:10px;border:1px solid #ddd6e5;border-radius:8px;background:#fff}.pastoral-report-comparison-card span,.pastoral-report-comparison-card small{display:block;font-size:10px;color:#625b6b}.pastoral-report-comparison-card strong{display:block;font-size:19px;margin:5px 0;color:#38264d}.pastoral-report-comparison-note{font-size:11px;color:#625b6b;margin:9px 0}.pastoral-report-people{margin-top:24px}.pastoral-report-people>strong{display:block;font-size:14px;margin-bottom:10px}.pastoral-report-person{display:flex;justify-content:space-between;gap:16px;padding:9px 2px;border-bottom:1px solid #e8e3ec;font-size:11px}.pastoral-report-person strong{font-size:12px}.pastoral-report-person span,.pastoral-report-no-data{color:#625b6b}.empty-state{font-size:12px;color:#625b6b}.note{margin-top:24px;padding-top:12px;border-top:1px solid #ddd6e5;font-size:10px;line-height:1.5;color:#625b6b}.footer{margin-top:24px;text-align:center;font-size:10px;color:#8a8291}@page{size:A4;margin:14mm}@media print{body{padding:0}.page{max-width:none}.pastoral-report-person{break-inside:avoid}.pastoral-report-people{break-inside:auto}}@media(max-width:620px){body{padding:16px}.pastoral-report-metrics{grid-template-columns:repeat(2,1fr)}.pastoral-report-person{flex-direction:column;gap:4px}.generated{text-align:left}}'+
 '</style></head><body><main class="page"><header class="brand"><strong>IPR SOIFORTES</strong><p>Relatório interno · Acompanhamento da juventude</p></header><section class="heading"><div><h1>Relatório mensal da juventude</h1><p>'+monthName+'</p></div><div class="generated">Gerado em '+new Date().toLocaleString('pt-BR')+'</div></section>'+reportHtml+'<p class="note">Este documento é destinado exclusivamente à liderança. Os indicadores consideram somente chamadas registradas no sistema. A taxa de presença é calculada sobre presenças e ausências; faltas justificadas são apresentadas separadamente. Encontros sem chamada não entram nos indicadores.</p><footer class="footer">IPR SOIFORTES · Documento interno e confidencial</footer></main></body></html>');
 popup.document.close();
 popup.focus();
 popup.onload=()=>{popup.print()};
}

async function loadPastoralDashboard(){
 const list=$('pastoral-participants-list'),summary=$('pastoral-summary'),attention=$('pastoral-attention');
 if(!list||!summary)return;
 list.replaceChildren();summary.replaceChildren();attention.hidden=true;attention.replaceChildren();
 const period=$('pastoral-period')?.value||'90',days=period==='all'?null:Number(period),cutoff=days?Date.now()-days*86400000:0;
 const {data:people,error:peopleError}=await db.from('participants').select('id,display_name,participant_type').eq('active',true).in('participant_type',['youth','child']).order('participant_type').order('display_name');
 if(peopleError)throw peopleError;
 const ids=(people||[]).map(p=>p.id);
 let records=[],allRecords=[],followups=[];
 if(ids.length){
  const [attendanceResult,followupResult]=await Promise.all([
   db.from('attendance_records').select('participant_id,status,recorded_at,study_sessions(id,title,starts_at)').in('participant_id',ids).order('recorded_at',{ascending:false}).limit(10000),
   db.from('pastoral_followups').select('id,participant_id,followup_date,outcome,note,created_at').in('participant_id',ids).order('followup_date',{ascending:false}).order('created_at',{ascending:false}).limit(3000)
  ]);
  if(attendanceResult.error)throw attendanceResult.error;
  if(followupResult.error)throw followupResult.error;
  allRecords=attendanceResult.data||[];
  records=allRecords.filter(r=>{const date=new Date(r.study_sessions?.starts_at||r.recorded_at).getTime();return !cutoff||date>=cutoff});
  followups=followupResult.data||[];
 }
 const sessionIds=new Set(records.map(r=>r.study_sessions?.id).filter(Boolean));
 const total={present:0,absent:0,justified:0};
 records.forEach(r=>{if(Object.prototype.hasOwnProperty.call(total,r.status))total[r.status]++});
 const reportMonth=$('pastoral-report-month');
 if(reportMonth&&!reportMonth.value){const now=new Date();reportMonth.value=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')}
 const monthKey=reportMonth?.value||'';
 const monthRecords=allRecords.filter(r=>{const d=new Date(r.study_sessions?.starts_at||r.recorded_at);return !Number.isNaN(d.getTime())&&d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')===monthKey});
 const monthTotals={present:0,absent:0,justified:0},monthSessions=new Set(),byPerson=new Map();
 monthRecords.forEach(r=>{if(r.study_sessions?.id)monthSessions.add(r.study_sessions.id);if(Object.prototype.hasOwnProperty.call(monthTotals,r.status))monthTotals[r.status]++;if(!byPerson.has(r.participant_id))byPerson.set(r.participant_id,{present:0,absent:0,justified:0});if(Object.prototype.hasOwnProperty.call(byPerson.get(r.participant_id),r.status))byPerson.get(r.participant_id)[r.status]++});
 const monthDecided=monthTotals.present+monthTotals.absent,monthRate=monthDecided?Math.round(monthTotals.present/monthDecided*100):null,report=$('pastoral-monthly-content');
 const [selectedYear,selectedMonth]=monthKey.split('-').map(Number),previousDate=new Date(selectedYear,selectedMonth-2,1),previousKey=previousDate.getFullYear()+'-'+String(previousDate.getMonth()+1).padStart(2,'0');
 const previousRecords=allRecords.filter(r=>{const d=new Date(r.study_sessions?.starts_at||r.recorded_at);return !Number.isNaN(d.getTime())&&d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')===previousKey});
 const previousTotals={present:0,absent:0,justified:0},previousSessions=new Set();
 previousRecords.forEach(r=>{if(r.study_sessions?.id)previousSessions.add(r.study_sessions.id);if(Object.prototype.hasOwnProperty.call(previousTotals,r.status))previousTotals[r.status]++});
 const previousDecided=previousTotals.present+previousTotals.absent,previousRate=previousDecided?Math.round(previousTotals.present/previousDecided*100):null;

 if(report){report.replaceChildren();const metrics=el('div','pastoral-report-metrics');const addMetric=(label,value,note)=>{const item=el('article','pastoral-report-metric');item.append(el('span','',label),el('strong','',String(value)),el('small','',note));metrics.append(item)};
 addMetric('Encontros com chamada',monthSessions.size,'No mês selecionado');addMetric('Jovens e crianças com registro',byPerson.size,'De '+people.length+' participantes ativos');addMetric('Presença',monthRate===null?'—':monthRate+'%',monthTotals.present+' presentes em '+monthDecided+' respostas');
 addMetric('Ausências',monthTotals.absent,monthTotals.justified+' justificadas à parte');report.append(metrics);
 const comparison=el('section','pastoral-report-comparison'),comparisonTitle=el('strong','','Comparação com '+previousDate.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}));
 comparison.append(comparisonTitle);
 const comparisonGrid=el('div','pastoral-report-comparison-grid');
 const compareMetric=(label,current,previous,format,difference)=>{const card=el('article','pastoral-report-comparison-card');card.append(el('span','',label),el('strong','',format(current)),el('small','',previous===null?'Mês anterior sem dados': 'Mês anterior: '+format(previous)));if(difference!==null)card.append(el('small','pastoral-report-delta',(difference>0?'+':'')+difference+(label==='Presença'?' pontos percentuais':' em relação ao mês anterior')));comparisonGrid.append(card)};
 compareMetric('Presença',monthRate,previousRate,v=>v===null?'—':v+'%',monthRate!==null&&previousRate!==null?monthRate-previousRate:null);
 compareMetric('Encontros com chamada',monthSessions.size,previousRecords.length?previousSessions.size:null,v=>String(v),previousRecords.length?monthSessions.size-previousSessions.size:null);
 comparison.append(comparisonGrid);
 const comparisonNote=el('p','pastoral-report-comparison-note',previousRate===null?'Ainda não há chamadas com respostas válidas no mês anterior para comparar a frequência.':monthRate===null?'Ainda não há respostas válidas no mês selecionado para comparar a frequência.':monthRate>previousRate?'A frequência aumentou em relação ao mês anterior.':monthRate<previousRate?'A frequência diminuiu em relação ao mês anterior.':'A frequência permaneceu no mesmo percentual do mês anterior.');

 comparison.append(comparisonNote);report.append(comparison);

 const trend=el('section','pastoral-report-trend'),trendTitle=el('strong','','Evolução da frequência · últimos 6 meses');
 trend.append(trendTitle,el('p','pastoral-report-trend-note','Percentual mensal de presença nas chamadas realizadas. Ausências justificadas ficam fora do cálculo.'));
 const trendRows=el('div','pastoral-report-trend-rows');
 const trendMonths=[];
 for(let offset=5;offset>=0;offset--){const d=new Date(selectedYear,selectedMonth-1-offset,1),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');trendMonths.push({date:d,key,present:0,absent:0})}
 allRecords.forEach(r=>{if(r.status!=='present'&&r.status!=='absent')return;const d=new Date(r.study_sessions?.starts_at||r.recorded_at);if(Number.isNaN(d.getTime()))return;const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),month=trendMonths.find(x=>x.key===key);if(month)month[r.status]++});
 trendMonths.forEach(month=>{const valid=month.present+month.absent,pct=valid?Math.round(month.present/valid*100):null,row=el('div','pastoral-report-trend-row'),label=el('span','pastoral-report-trend-label',month.date.toLocaleDateString('pt-BR',{month:'short',year:'2-digit'})),track=el('div','pastoral-report-trend-track'),bar=el('div','pastoral-report-trend-bar'),value=el('strong','pastoral-report-trend-value',pct===null?'—':pct+'% · '+valid+' resp.');track.setAttribute('role','img');track.setAttribute('aria-label',pct===null?'Sem chamadas registradas':pct+'% de presença');bar.style.width=(pct===null?0:pct)+'%';track.append(bar);row.append(label,track,value);if(pct===null)row.classList.add('is-empty');trendRows.append(row)});
 trend.append(trendRows);report.append(trend);

 const listBox=el('div','pastoral-report-people');listBox.append(el('strong','',monthRecords.length?'Detalhamento por pessoa':'Nenhuma chamada registrada neste mês'));
 if(!monthRecords.length)listBox.append(el('p','empty-state','Não há registros de chamadas para o mês selecionado.'));
 else people.filter(p=>byPerson.has(p.id)).forEach(p=>{const v=byPerson.get(p.id),valid=v.present+v.absent,pct=valid?Math.round(v.present/valid*100):null,row=el('div','pastoral-report-person');row.append(el('strong','',p.display_name),el('span','',(pct===null?'Sem respostas válidas':pct+'% de presença')+' · '+v.present+' presentes · '+v.absent+' ausências · '+v.justified+' justificadas'));listBox.append(row)});
 const noData=people.length-byPerson.size;if(noData)listBox.append(el('small','pastoral-report-no-data',noData+' participante(s) ativo(s) sem registro no mês.'));
 report.append(listBox);
 }
 const decided=total.present+total.absent,rate=decided?Math.round(total.present/decided*100):null;
 const metric=(label,value,note)=>{const card=el('article','pastoral-metric'),name=el('span','',label),number=el('strong','',String(value)),detail=el('small','',note);card.append(name,number,detail);summary.append(card)};
 metric('Jovens e crianças',people.length,'Todos os participantes ativos');
 metric('Chamadas registradas',sessionIds.size,'Encontros com presença lançada');
 metric('Presença nas chamadas',rate===null?'—':rate+'%',rate===null?'Ainda sem registros':total.present+' presentes de '+decided+' respostas válidas');
 metric('Ausências registradas',total.absent,'Justificativas são contabilizadas à parte');
 if(!people.length){list.append(el('p','empty-state','Nenhum jovem ou criança ativo cadastrado.'));return}
 const flagged=[];
 const outcomeLabel={contacted:'Conversa realizada',attempted:'Tentativa de contato',pending:'Retorno pendente'};
 list.parentElement.querySelectorAll('.pastoral-filters').forEach(node=>node.remove());
 const filters=el('div','pastoral-filters');
 const search=el('input');search.type='search';search.placeholder='Pesquisar jovem ou criança pelo nome…';search.setAttribute('aria-label','Pesquisar jovem ou criança pelo nome');
 const filter=el('select');[['all','Todos'],['attention','Precisam de atenção'],['no-records','Sem chamadas'],['contacted','Com contato registrado']].forEach(([v,l])=>filter.add(new Option(l,v)));
 filters.append(search,filter);list.before(filters);
 const applyFilters=()=>{const term=search.value.trim().toLocaleLowerCase('pt-BR'),mode=filter.value;list.querySelectorAll('.pastoral-person-card').forEach(card=>{const name=card.dataset.name||'',state=card.dataset.state||'';card.hidden=!(name.includes(term)&&(mode==='all'||state===mode))})};
 search.addEventListener('input',applyFilters);filter.addEventListener('change',applyFilters);
 people.forEach(person=>{
  const own=records.filter(r=>r.participant_id===person.id).sort((a,b)=>new Date(b.study_sessions?.starts_at||b.recorded_at)-new Date(a.study_sessions?.starts_at||a.recorded_at));
  const counts={present:0,absent:0,justified:0};own.forEach(r=>{if(Object.prototype.hasOwnProperty.call(counts,r.status))counts[r.status]++});
  const valid=counts.present+counts.absent,pct=valid?Math.round(counts.present/valid*100):null;
  const consecutive=own.length>=2&&own[0].status==='absent'&&own[1].status==='absent'&&own[0].study_sessions?.id!==own[1].study_sessions?.id;
  const personFollowups=followups.filter(x=>x.participant_id===person.id);
  const latestFollowup=personFollowups[0];
  const careNeeded=consecutive||latestFollowup?.outcome==='pending';
  const cardState=careNeeded?'attention':!own.length?'no-records':personFollowups.length?'contacted':'all';
  const isChild=person.participant_type==='child';const details=el('details','pastoral-person-card'+(isChild?' pastoral-child-card':' pastoral-youth-card'));details.dataset.name=person.display_name.toLocaleLowerCase('pt-BR');details.dataset.state=cardState;
  const head=el('summary','pastoral-person-summary'),name=el('strong','',person.display_name),status=el('span','pastoral-person-rate',pct===null?'Sem chamadas':pct+'% de presença');
  head.append(name,el('span','pastoral-type-tag',isChild?'🧒 Criança':'🧑 Jovem'),status);details.append(head);
  const totals=el('div','pastoral-person-totals');
  totals.append(el('span','','🙋 '+counts.present+' presentes'),el('span','','✖ '+counts.absent+' ausências'),el('span','','🟡 '+counts.justified+' justificadas'));
  details.append(totals);
  if(careNeeded){let cueText;if(consecutive)cueText='Sugestão de cuidado: houve duas ausências consecutivas nas chamadas registradas. Vale considerar uma conversa acolhedora, sem presumir o motivo.';else{const pendingDate=new Date((latestFollowup.followup_date||'').slice(0,10)+'T00:00:00');const today=new Date();today.setHours(0,0,0,0);const elapsed=Math.max(0,Math.floor((today-pendingDate)/86400000));cueText='Há um retorno marcado como pendente'+(Number.isNaN(pendingDate.getTime())?'':elapsed===0?' desde hoje':` há ${elapsed} dia(s)`)+'. Vale verificar se alguém da liderança pode dar continuidade.';}details.append(el('p','pastoral-care-cue',cueText));flagged.push(person.display_name)}
  const lastRecord=own[0],lastDate=lastRecord?new Date(lastRecord.study_sessions?.starts_at||lastRecord.recorded_at):null;
  const personalMeta=el('div','pastoral-person-meta');
  personalMeta.append(el('span','',own.length+' encontro(s) com chamada'),el('span','',lastDate?'Último registro: '+lastDate.toLocaleDateString('pt-BR'):'Sem último registro'));
  if(lastRecord?.study_sessions?.id){
   const calendarJump=btn('Abrir data no calendário',async()=>{
    const sessionDate=new Date(lastRecord.study_sessions?.starts_at||lastRecord.recorded_at);
    if(Number.isNaN(sessionDate.getTime()))return;
    calendarMonth=new Date(sessionDate.getFullYear(),sessionDate.getMonth(),1);
    selectedCalendarDate=calendarDateKey(sessionDate);
    calendarFocusSessionId=lastRecord.study_sessions.id;calendarFocusParticipantId=person.id;
    try{await showSection('communication')}catch(error){alert('Não foi possível abrir o calendário: '+error.message)}
   },'secondary small-button pastoral-calendar-jump');
   personalMeta.append(calendarJump);
  }
  details.append(personalMeta);
  const monthly=new Map();
  own.forEach(r=>{
   if(r.status!=='present'&&r.status!=='absent')return;
   const date=new Date(r.study_sessions?.starts_at||r.recorded_at);
   if(Number.isNaN(date.getTime()))return;
   const key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
   if(!monthly.has(key))monthly.set(key,{present:0,absent:0});
   monthly.get(key)[r.status]++;
  });
  const trend=el('section','pastoral-attendance-trend');
  trend.append(el('strong','','Evolução da frequência'));
  if(monthly.size){
   const months=[...monthly.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-6);
   const bars=el('div','pastoral-trend-bars');
   months.forEach(([key,value])=>{
    const [year,month]=key.split('-').map(Number),label=new Date(year,month-1,1).toLocaleDateString('pt-BR',{month:'short'}).replace('.','');
    const valid=value.present+value.absent,pct=valid?Math.round(value.present/valid*100):0;
    const line=el('div','pastoral-trend-row'),monthLabel=el('span','pastoral-trend-month',label),track=el('div','pastoral-trend-track'),fill=el('div','pastoral-trend-fill'),valueLabel=el('strong','pastoral-trend-value',valid?pct+'%':'—');
    fill.style.width=pct+'%';track.setAttribute('role','img');track.setAttribute('aria-label',valid?pct+' por cento de presença':'Sem respostas válidas');track.append(fill);
    line.append(monthLabel,track,valueLabel);bars.append(line);
   });
   trend.append(bars,el('small','pastoral-trend-note','Percentual mensal considera presenças e ausências; justificativas ficam fora do cálculo.'));
  }else trend.append(el('p','helper-note','Ainda não há dados suficientes para mostrar a evolução.'));
  details.append(trend);
  const comparison=el('section','pastoral-attendance-comparison');
  comparison.append(el('strong','','Comparativo de frequência'));
  const comparisonOwn=allRecords.filter(r=>r.participant_id===person.id&&(r.status==='present'||r.status==='absent'));
  const datedComparison=comparisonOwn.map(r=>({record:r,date:new Date(r.study_sessions?.starts_at||r.recorded_at)})).filter(x=>!Number.isNaN(x.date.getTime()));
  if(datedComparison.length){
   const latest=datedComparison.reduce((max,x)=>x.date>max?x.date:max,datedComparison[0].date);
   const recentStart=new Date(latest.getFullYear(),latest.getMonth()-2,1);
   const recentEnd=new Date(latest.getFullYear(),latest.getMonth()+1,1);
   const previousStart=new Date(latest.getFullYear(),latest.getMonth()-5,1);
   const summarize=items=>{const present=items.filter(x=>x.record.status==='present').length,absent=items.filter(x=>x.record.status==='absent').length,total=present+absent;return {present,total,rate:total?Math.round(present/total*100):null}};
   const recent=summarize(datedComparison.filter(x=>x.date>=recentStart&&x.date<recentEnd));
   const previous=summarize(datedComparison.filter(x=>x.date>=previousStart&&x.date<recentStart));
   if(recent.total>=3&&previous.total>=3){
    const delta=recent.rate-previous.rate;
    const state=delta>=5?'up':delta<=-5?'down':'steady';
    const label=state==='up'?'Melhora na frequência':state==='down'?'Queda na frequência':'Padrão estável';
    const deltaText=(delta>0?'+':'')+delta+' pontos percentuais';
    comparison.classList.add('is-'+state);
    comparison.append(el('span','pastoral-comparison-status',label),el('p','pastoral-comparison-detail','3 meses mais recentes com registros: '+recent.rate+'% ('+recent.total+' respostas) · 3 meses anteriores: '+previous.rate+'% ('+previous.total+' respostas).'));
    comparison.append(el('small','pastoral-comparison-delta',deltaText+' em relação ao período anterior.'));
    if(state==='down')comparison.append(el('p','pastoral-comparison-care','Vale acompanhar com carinho e considerar uma conversa acolhedora, sem presumir o motivo das ausências.'));
   }else{
    comparison.append(el('span','pastoral-comparison-status','Dados insuficientes para comparar'),el('p','pastoral-comparison-detail','São necessárias pelo menos 3 respostas válidas em cada período de 3 meses. No período recente: '+recent.total+'; no anterior: '+previous.total+'.'));
   }
  }else comparison.append(el('p','pastoral-comparison-detail','Ainda não há presenças ou ausências registradas para comparar.'));
  details.append(comparison);
  const history=el('div','pastoral-person-history');
  const appendRecord=r=>{
   const session=r.study_sessions||{},row=el('div','pastoral-record-row'),date=new Date(session.starts_at||r.recorded_at),label=r.status==='present'?'🙋 Presente':r.status==='absent'?'✖ Ausente':r.status==='justified'?'🟡 Justificada':'—';
   row.append(el('strong','',session.title||'Encontro'),el('span','',date.toLocaleDateString('pt-BR')+' · '+label));history.append(row);
  };
  if(own.length){
   own.slice(0,8).forEach(appendRecord);
   if(own.length>8){
    const older=el('details','pastoral-older-history'),olderSummary=el('summary','','Ver histórico completo ('+own.length+' encontros)');
    const olderList=el('div','pastoral-older-history-list');
    own.slice(8).forEach(appendRecord);
    while(history.children.length>8)olderList.append(history.children[8]);
    older.append(olderSummary,olderList);history.append(older);
   }
  }else history.append(el('p','helper-note','Ainda não há chamadas registradas para este jovem.'));
  details.append(history);
  const followupPanel=el('details','pastoral-followup-panel'),followupSummary=el('summary','','🤝 Registro de contato · '+personFollowups.length);
  followupPanel.append(followupSummary);
  if(personFollowups.length){
   const log=el('div','pastoral-followup-log');
   personFollowups.slice(0,6).forEach(item=>{
    const entry=el('article','pastoral-followup-entry'),top=el('div','pastoral-followup-entry-top');
    top.append(el('strong','',outcomeLabel[item.outcome]||'Contato registrado'),el('time','',new Date(item.followup_date+'T12:00:00').toLocaleDateString('pt-BR')));
    entry.append(top);
    if(item.note)entry.append(el('p','',item.note));
    log.append(entry);
   });
   followupPanel.append(log);
  }else followupPanel.append(el('p','helper-note','Nenhum contato registrado ainda.'));
  const form=el('form','pastoral-followup-form'),formTitle=el('strong','','Registrar acompanhamento');
  const dateLabel=el('label','','Data'),dateInput=el('input');dateInput.type='date';dateInput.required=true;dateInput.value=calendarDateKey(new Date());dateLabel.append(dateInput);
  const outcomeLabelEl=el('label','','Como foi o contato?'),outcome=el('select');
  [['contacted','Conversa realizada'],['attempted','Tentei contato'],['pending','Precisa de retorno']].forEach(([v,l])=>outcome.add(new Option(l,v)));
  outcomeLabelEl.append(outcome);
  const noteLabel=el('label','','Observação privada (opcional)'),note=el('textarea');note.rows=3;note.maxLength=2000;note.placeholder='Registre somente o necessário para dar continuidade ao cuidado.';noteLabel.append(note);
  const save=btn('Salvar registro',async()=>{});
  save.type='submit';
  form.append(formTitle,dateLabel,outcomeLabelEl,noteLabel,save);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!dateInput.value)return;
   save.disabled=true;save.textContent='Salvando…';
   try{
    const {error}=await db.from('pastoral_followups').insert({participant_id:person.id,followup_date:dateInput.value,outcome:outcome.value,note:note.value.trim()||null});
    if(error)throw error;
    await loadPastoralDashboard();
   }catch(error){alert('Não foi possível salvar o acompanhamento: '+error.message);save.disabled=false;save.textContent='Salvar registro'}
  });
  followupPanel.append(form);details.append(followupPanel);list.append(details);
 });
 applyFilters();
 if(flagged.length){
  attention.hidden=false;
  attention.append(el('strong','','Acompanhamento sugerido'));
  attention.append(el('p','',flagged.length+' participante(s) têm um ponto de acompanhamento: ausência consecutiva ou retorno pendente. É um lembrete privado para a liderança, não um diagnóstico nem uma notificação automática.'));
 }
 if(!records.length)list.prepend(el('p','empty-state','Ainda não há chamadas no período. Você já pode registrar contatos pastorais; os indicadores de frequência aparecerão após as primeiras chamadas.'));
}

async function loadTargets(){const box=$('announcement-targets');if(!box)return;box.replaceChildren();const [{data:groups,error:ge},{data:people,error:pe}]=await Promise.all([db.from('groups').select('id,name').eq('active',true).order('name'),db.from('participants').select('id,display_name').eq('active',true).order('display_name')]);if(ge||pe)throw ge||pe;const details=el('details','recipient-picker'),summary=el('summary','recipient-picker-summary'),summaryTitle=el('strong','','Quem deve receber?'),summaryValue=el('span','recipient-picker-value','Todos os participantes'),options=el('div','target-picker recipient-picker-options');details.append(summary,options);summary.append(summaryTitle,summaryValue);box.append(details);const allLabel=el('label','target-option target-all'),all=el('input');all.type='checkbox';all.dataset.kind='all';all.checked=true;allLabel.append(all,document.createTextNode('Todos os participantes'));options.append(allLabel,el('strong','target-heading','Funções da igreja'));(groups||[]).forEach(g=>{const l=el('label','target-option'),c=el('input');c.type='checkbox';c.dataset.kind='group';c.value=g.id;l.append(c,document.createTextNode(g.name));options.append(l)});options.append(el('strong','target-heading','Pessoas específicas'));(people||[]).forEach(p=>{const l=el('label','target-option'),c=el('input');c.type='checkbox';c.dataset.kind='participant';c.value=p.id;l.append(c,document.createTextNode(p.display_name));options.append(l)});const updateSummary=()=>{const selectedGroups=[...options.querySelectorAll('input[data-kind="group"]:checked')].length,selectedPeople=[...options.querySelectorAll('input[data-kind="participant"]:checked')].length;summaryValue.textContent=all.checked?'Todos os participantes':([selectedGroups?selectedGroups+' função(ões)':null,selectedPeople?selectedPeople+' pessoa(s)':null].filter(Boolean).join(' · ')||'Selecione o público')};all.addEventListener('change',()=>{if(all.checked)options.querySelectorAll('input:not([data-kind="all"])').forEach(x=>x.checked=false);updateSummary()});options.querySelectorAll('input:not([data-kind="all"])').forEach(c=>c.addEventListener('change',()=>{if(c.checked)all.checked=false;if(!options.querySelector('input:not([data-kind="all"]):checked'))all.checked=true;updateSummary()}));updateSummary()}
function getRecipients(){const box=$('announcement-targets'),all=box.querySelector('input[data-kind="all"]');return all?.checked?{all:true,groups:[],participants:[]}:{all:false,groups:[...box.querySelectorAll('input[data-kind="group"]:checked')].map(x=>x.value),participants:[...box.querySelectorAll('input[data-kind="participant"]:checked')].map(x=>x.value)}}
async function ensureSessionForAnnouncement(a){
 if(!['study','rehearsal','event'].includes(a.communication_type)||!a.event_starts_at)return;
 const {data:existing,error:lookupError}=await db.from('study_sessions').select('id').eq('announcement_id',a.id).order('starts_at').limit(1).maybeSingle();if(lookupError)throw lookupError;
 const interval=Number(a.recurrence_interval_days)||0;
 let sessionIds=[];
 if(existing){const {data:rows,error}=await db.from('study_sessions').update({status:'scheduled'}).eq('announcement_id',a.id).select('id');if(error)throw error;sessionIds=(rows||[]).map(x=>x.id)}
 else{
  const user=await currentUser(),first=new Date(a.event_starts_at),count=interval?12:1,seriesKey=interval?crypto.randomUUID():null;
  const rows=Array.from({length:count},(_,i)=>({announcement_id:a.id,title:a.title,description:a.body,starts_at:new Date(first.getTime()+i*interval*86400000).toISOString(),location:a.event_location||null,status:'scheduled',audience:a.audience==='all'?'all':'targeted',group_id:null,recurrence_key:seriesKey?`${seriesKey}:${i+1}`:null,created_by:user.id}));
  const {data:created,error}=await db.from('study_sessions').insert(rows).select('id');if(error)throw error;sessionIds=(created||[]).map(x=>x.id);
 }
 if(a.audience!=='all'&&sessionIds.length){
  const [{data:groups,error:ge},{data:people,error:pe}]=await Promise.all([db.from('announcement_group_targets').select('group_id').eq('announcement_id',a.id),db.from('announcement_participant_targets').select('participant_id').eq('announcement_id',a.id)]);if(ge||pe)throw ge||pe;
  const groupRows=sessionIds.flatMap(session_id=>(groups||[]).map(x=>({session_id,group_id:x.group_id}))),personRows=sessionIds.flatMap(session_id=>(people||[]).map(x=>({session_id,participant_id:x.participant_id})));
  if(groupRows.length){const {error}=await db.from('study_session_group_targets').insert(groupRows);if(error)throw error}
  if(personRows.length){const {error}=await db.from('study_session_participant_targets').insert(personRows);if(error)throw error}
 }
}
function localDateTimeParts(value){
 if(!value)return {date:'',time:'19:30'};
 const d=new Date(value),pad=n=>String(n).padStart(2,'0');
 return {date:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),time:pad(d.getHours())+':'+pad(d.getMinutes())};
}
function openAnnouncementEditor(a){
 const old=document.getElementById('announcement-edit-dialog');if(old)old.remove();
 const dialog=document.createElement('dialog');dialog.id='announcement-edit-dialog';dialog.className='app-dialog';
 const form=document.createElement('form');form.className='management-form announcement-edit-form';
 const heading=el('h3','','Editar comunicação');
 const field=(labelText,control)=>{const wrap=el('div','dialog-field');wrap.append(el('label','',labelText),control);return wrap};
 const title=el('input');title.maxLength=160;title.value=a.title||'';
 const body=el('textarea');body.rows=6;body.value=a.body||'';
 const priority=el('select');[['normal','Normal'],['important','Importante'],['urgent','Urgente']].forEach(([v,l])=>priority.add(new Option(l,v)));priority.value=a.priority||'normal';
 const ackReminder=el('input');ackReminder.type='checkbox';ackReminder.checked=a.ack_reminders_enabled===true;
 const parts=localDateTimeParts(a.event_starts_at);
 const date=el('input');date.type='date';date.value=parts.date;
 const time=el('input');time.type='time';time.value=parts.time;
 const location=el('input');location.maxLength=180;location.value=a.event_location||'';location.placeholder='Local do encontro';
 const eventType=['study','rehearsal','event'].includes(a.communication_type);
 const eventBox=el('div','dialog-event-fields');eventBox.hidden=!eventType;
 eventBox.append(field('Data',date),field('Horário',time),field('Local',location));
 const mediaInfo=el('p','helper-note',a.media_url?'Mídia atual da publicação:':'Esta comunicação ainda não tem imagem ou vídeo.');
 const mediaPreview=el('div','announcement-edit-media-preview');
 if(a.media_url){
  const currentMedia=a.media_type==='video'?el('video','announcement-edit-current-media'):el('img','announcement-edit-current-media');
  currentMedia.src=a.media_url;
  if(a.media_type==='video'){currentMedia.controls=true;currentMedia.playsInline=true}else currentMedia.alt='Imagem atualmente publicada';
  mediaPreview.append(currentMedia);
 }else mediaPreview.append(el('p','helper-note','Nenhuma mídia cadastrada nesta comunicação.'));
 const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime';
 const removeWrap=el('label','dialog-check'),remove=el('input');remove.type='checkbox';removeWrap.append(remove,document.createTextNode(' Remover a mídia atual'));
 const actions=el('div','dialog-actions'),cancel=btn('Cancelar',()=>dialog.close(),'secondary'),save=btn('Salvar alterações',null,'primary');save.type='submit';actions.append(cancel,save);
 form.append(heading,field('Título',title),field('Mensagem',body),field('Importância',priority));if(!eventType)form.append(field('Confirmação de ciência',ackReminder));form.append(eventBox,mediaInfo,mediaPreview,field('Substituir imagem ou vídeo',file));
 if(a.media_url)form.append(removeWrap);
 form.append(actions);dialog.append(form);document.body.append(dialog);
 form.addEventListener('submit',async e=>{
  e.preventDefault();save.disabled=true;save.textContent='Salvando…';
  try{
   const eventType=['study','rehearsal','event'].includes(a.communication_type);
   if(eventType&&!date.value)throw new Error('Informe a data do encontro.');
   const patch={title:title.value.trim()||a.title,body:body.value.trim(),priority:priority.value,ack_reminders_enabled:!eventType&&ackReminder.checked,event_starts_at:eventType?new Date(date.value+'T'+(time.value||'19:30')+':00').toISOString():null,event_location:eventType?(location.value.trim()||null):null,recurrence_interval_days:eventType?Number(a.recurrence_interval_days||0):0};
   const selected=file.files?.[0];
   if(selected){
    if(selected.size>50*1024*1024)throw new Error('O arquivo deve ter no máximo 50 MB.');
    if(!['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'].includes(selected.type))throw new Error('Formato de mídia não permitido.');
    const path=Date.now()+'-'+crypto.randomUUID()+'-'+selected.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const {error:uploadError}=await db.storage.from('announcement-media').upload(path,selected,{contentType:selected.type,upsert:false});if(uploadError)throw uploadError;
    patch.media_url=db.storage.from('announcement-media').getPublicUrl(path).data.publicUrl;patch.media_type=selected.type.startsWith('video/')?'video':'image';
   }else if(remove.checked){patch.media_url=null;patch.media_type=null}
   const {error}=await db.from('announcements').update(patch).eq('id',a.id);if(error)throw error;
   if(eventType){
    const {data:sessions,error:sessionError}=await db.from('study_sessions').select('id').eq('announcement_id',a.id).order('starts_at');if(sessionError)throw sessionError;
    const first=new Date(patch.event_starts_at),interval=patch.recurrence_interval_days;
    if(sessions?.length){
     for(let i=0;i<sessions.length;i++){
      const {error:se}=await db.from('study_sessions').update({title:patch.title,description:patch.body,location:patch.event_location,starts_at:new Date(first.getTime()+i*interval*86400000).toISOString()}).eq('id',sessions[i].id);if(se)throw se;
     }
    }else if(a.published)await ensureSessionForAnnouncement({...a,...patch});
   }
   dialog.close();await loadAnnouncements();await loadSessions();msg('announcement-message','Comunicação atualizada com sucesso.');
  }catch(err){alert('Não foi possível salvar as alterações: '+err.message)}
  finally{save.disabled=false;save.textContent='Salvar alterações'}
 });
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.showModal();
}

async function loadAnnouncements(){
 const {data,error}=await db.from('announcements').select('id,title,body,priority,audience,published,created_at,media_url,media_type,communication_type,event_starts_at,event_location,recurrence_interval_days,expires_at,ack_reminders_enabled').order('created_at',{ascending:false}).limit(100);if(error)throw error;
 const box=$('announcements-list');box.replaceChildren();if(!data?.length){box.textContent='Nenhuma comunicação cadastrada.';return}
 const ids=data.map(a=>a.id),now=new Date();
 const [futureResult,ackResult,peopleResult,groupTargetResult,participantTargetResult,membershipResult]=await Promise.all([
  db.from('study_sessions').select('announcement_id').in('announcement_id',ids).eq('status','scheduled').gte('starts_at',now.toISOString()),
  db.from('announcement_acknowledgements').select('announcement_id,participant_id,viewed_at,acknowledged_at,attendance_response').in('announcement_id',ids),
  db.from('participants').select('id,display_name').eq('active',true).order('display_name'),
  db.from('announcement_group_targets').select('announcement_id,group_id').in('announcement_id',ids),
  db.from('announcement_participant_targets').select('announcement_id,participant_id').in('announcement_id',ids),
  db.from('participant_groups').select('participant_id,group_id')
 ]);
 if(futureResult.error)throw futureResult.error;
 for(const result of [ackResult,peopleResult,groupTargetResult,participantTargetResult,membershipResult])if(result.error)throw result.error;
 const acknowledgements=ackResult.data||[],people=peopleResult.data||[],groupTargets=groupTargetResult.data||[],participantTargets=participantTargetResult.data||[],memberships=membershipResult.data||[];
 const acknowledgementMap=new Map(acknowledgements.map(x=>[x.announcement_id+'|'+x.participant_id,x]));
 const audienceFor=a=>{
  if(a.audience==='all')return people;
  const ids=new Set();
  if(a.audience==='groups'||a.audience==='targeted'){
   const groups=new Set(groupTargets.filter(x=>x.announcement_id===a.id).map(x=>x.group_id));
   memberships.filter(x=>groups.has(x.group_id)).forEach(x=>ids.add(x.participant_id));
  }
  if(a.audience==='participants'||a.audience==='targeted')participantTargets.filter(x=>x.announcement_id===a.id).forEach(x=>ids.add(x.participant_id));
  return people.filter(x=>ids.has(x.id));
 };
 const hasFuture=new Set((futureResult.data||[]).map(x=>x.announcement_id));
 const expired=a=>(a.expires_at&&new Date(a.expires_at)<=now)||(['study','rehearsal','event'].includes(a.communication_type)&&a.event_starts_at&&new Date(a.event_starts_at)<=now&&!hasFuture.has(a.id));
 const active=data.filter(a=>!expired(a)),history=data.filter(expired);
 const tabs=el('div','announcement-admin-tabs'),activeBox=el('div','announcement-admin-list'),historyBox=el('div','announcement-admin-list');
 const activeBtn=btn('Ativos · '+active.length,()=>{activeBox.hidden=false;historyBox.hidden=true;activeBtn.classList.add('active');historyBtn.classList.remove('active')},'secondary small-button active');
 const historyBtn=btn('Histórico · '+history.length,()=>{activeBox.hidden=true;historyBox.hidden=false;historyBtn.classList.add('active');activeBtn.classList.remove('active')},'secondary small-button');tabs.append(activeBtn,historyBtn);historyBox.hidden=true;
 const render=(rows,target,isHistory)=>{if(!rows.length){target.append(el('p','empty-state',isHistory?'Nenhuma comunicação no histórico.':'Nenhuma comunicação ativa.'));return}
 rows.forEach(a=>{const row=el('article','management-item announcement-admin-item'),preview=el('div','announcement-admin-preview');
 if(a.media_url){const m=a.media_type==='video'?el('video','announcement-admin-thumb'):el('img','announcement-admin-thumb');m.src=a.media_url;if(a.media_type==='video'){m.muted=true;m.controls=true;m.preload='metadata';m.playsInline=true}else{m.alt='Prévia de '+a.title;m.loading='lazy'}preview.append(m)}else preview.append(el('div','announcement-admin-no-media','Sem imagem'));
 const info=el('div','announcement-admin-info'),title=el('strong','',a.title),detail=el('p','',(a.communication_type==='study'?'Estudo semanal':a.communication_type==='rehearsal'?'Ensaio':a.communication_type==='event'?'Evento':a.communication_type==='urgent'?'Aviso urgente':'Aviso')+' · '+(a.published?'Publicado':'Rascunho')+' · '+(a.audience==='all'?'Todos':'Público selecionado')+(a.event_starts_at?' · '+fmt(a.event_starts_at):''));info.append(title,detail);if(isHistory)info.append(el('small','announcement-history-label','No histórico · chamadas de estudo preservadas'));
 const recipients=audienceFor(a),viewed=recipients.filter(p=>acknowledgementMap.get(a.id+'|'+p.id)?.viewed_at),confirmed=recipients.filter(p=>acknowledgementMap.get(a.id+'|'+p.id)?.acknowledged_at);
 const eventNotice=['event','rehearsal','study'].includes(a.communication_type)&&!!a.event_starts_at;
 const going=eventNotice?recipients.filter(p=>acknowledgementMap.get(a.id+'|'+p.id)?.attendance_response==='going'):[],notGoing=eventNotice?recipients.filter(p=>acknowledgementMap.get(a.id+'|'+p.id)?.attendance_response==='not_going'):[];
 const tracking=el('details','announcement-ack-details'),trackingSummary=el('summary','',eventNotice?'🙋 '+going.length+' vão · 🙅 '+notGoing.length+' não vão · ⏳ '+(recipients.length-going.length-notGoing.length)+' sem resposta':'Acompanhamento · '+viewed.length+'/'+recipients.length+' visualizaram · '+confirmed.length+'/'+recipients.length+' confirmaram ciência');
 const trackingList=el('div','announcement-ack-list');
 if(!recipients.length)trackingList.append(el('p','muted','Nenhum destinatário ativo identificado para este comunicado.'));
 recipients.forEach(person=>{
  const record=acknowledgementMap.get(a.id+'|'+person.id),status=eventNotice?(record?.attendance_response==='going'?'🙋 Vai':record?.attendance_response==='not_going'?'🙅 Não vai':'⏳ Sem resposta'):record?.acknowledged_at?'Confirmou que está ciente':record?.viewed_at?'Visualizou, mas não confirmou':'Ainda não visualizou';
  const line=el('div','announcement-ack-person'),name=el('span','',person.display_name),stateLabel=el('small',eventNotice?(record?.attendance_response==='going'?'is-acknowledged':record?.attendance_response==='not_going'?'is-not-going':'is-pending'):record?.acknowledged_at?'is-acknowledged':record?.viewed_at?'is-viewed':'is-pending',status);
  line.append(name,stateLabel);trackingList.append(line);
 });
 tracking.append(trackingSummary,trackingList);info.append(tracking);
 const actions=el('div','session-actions');actions.append(btn('↗ Compartilhar',()=>shareAnnouncement(a),'secondary small-button'));actions.append(btn('WhatsApp',()=>shareAnnouncementWhatsApp(a),'whatsapp-share-button small-button'));actions.append(btn('Editar',()=>openAnnouncementEditor(a)));
 actions.append(btn(a.published?'Tornar rascunho':'Publicar',async()=>{try{if(!a.published)await ensureSessionForAnnouncement(a);const {error}=await db.from('announcements').update({published:!a.published}).eq('id',a.id);if(error)throw error;await loadAnnouncements();await loadSessions()}catch(e){alert('Não foi possível atualizar a comunicação: '+e.message)}}));
 actions.append(btn('Arquivar',async()=>{if(!confirm('Arquivar esta comunicação? As chamadas e os registros de estudo vinculados serão preservados.'))return;try{const {error}=await db.from('announcements').update({published:false}).eq('id',a.id);if(error)throw error;await loadAnnouncements()}catch(e){alert('Não foi possível arquivar: '+e.message)}}));
 actions.append(btn('Excluir aviso',async()=>{if(!confirm('Excluir definitivamente este aviso e suas confirmações? Os encontros e as chamadas já registradas serão preservados, mas o aviso não poderá ser recuperado.'))return;try{const {error}=await db.from('announcements').delete().eq('id',a.id);if(error)throw error;await loadAnnouncements();await loadSessions()}catch(e){alert('Não foi possível excluir o aviso: '+e.message)}}));
 row.append(preview,info,actions);target.append(row)})};
 render(active,activeBox,false);render(history,historyBox,true);box.append(tabs,activeBox,historyBox);
}

function showGrowthTab(name){document.querySelectorAll('[data-growth-tab]').forEach(b=>b.classList.toggle('active',b.dataset.growthTab===name));document.querySelectorAll('.growth-panel').forEach(p=>p.hidden=p.id!=='growth-'+name);if(name==='library')loadSpiritual().catch(e=>msg('spiritual-message',e.message));if(name==='views')loadContentViews().catch(e=>msg('content-views-list',e.message));if(name==='sources')Promise.all([loadSources(),loadDailyVerses()]).catch(e=>msg('daily-verse-message',e.message));}
document.querySelectorAll('[data-growth-tab]').forEach(b=>b.addEventListener('click',()=>showGrowthTab(b.dataset.growthTab)));
$('source-ai-shortcut').addEventListener('click',()=>showGrowthTab('ai'));
async function loadSpiritual(){
 const {data,error}=await db.from('spiritual_contents').select('id,title,summary,content_type,published,created_at,external_url').neq('content_type','verse').order('created_at',{ascending:false}).limit(150);
 if(error)throw error;
 const box=$('spiritual-list');box.replaceChildren();
 const cleanupButton=btn('Limpar textos de toda a biblioteca',async()=>{
  if(!confirm('Revisar a limpeza de todos os estudos, devocionais, pregações, vídeos, músicas, leituras e artigos já cadastrados? Serão ajustados somente resumo e corpo do texto. Títulos, categorias, links, publicação e o Versículo do Dia não serão alterados.'))return;
  cleanupButton.disabled=true;cleanupButton.textContent='Limpando conteúdos…';
  try{
   const {data:all,error:readError}=await db.from('spiritual_contents').select('id,summary,body').neq('content_type','verse').order('created_at',{ascending:false}).limit(1000);
   if(readError)throw readError;
   let changed=0,failed=0;
   for(const c of all||[]){
    const summary=cleanContentText(c.summary),body=cleanContentText(c.body);
    if(summary===String(c.summary||'')&&body===String(c.body||''))continue;
    const {error:updateError}=await db.from('spiritual_contents').update({summary:summary||null,body:body||null}).eq('id',c.id);
    if(updateError)failed++;else changed++;
   }
   msg('spiritual-message',changed+' conteúdo(s) revisados.'+(failed?' '+failed+' falha(s).':'')+' O Versículo do Dia foi preservado.');
   await loadSpiritual();
  }catch(e){alert('Não foi possível concluir a limpeza: '+e.message)}
  finally{cleanupButton.disabled=false;cleanupButton.textContent='Limpar textos de toda a biblioteca'}
 },'secondary small-button');
 cleanupButton.classList.add('library-cleanup-button');box.append(cleanupButton);
 if(!data.length)box.append(el('p','empty-state','Nenhum conteúdo cadastrado.'));
 const labels={study:'Estudo bíblico',devotional:'Devocional',video:'Vídeo',sermon:'Pregação',music:'Música',bible_reading:'Leitura bíblica',external:'Artigo / reflexão / link'};
 const types=Object.entries(labels);
 const organizerToggle=btn('▦ Ver conteúdos salvos por categoria',()=>{
  organizedLibrary.hidden=!organizedLibrary.hidden;
  organizerToggle.textContent=organizedLibrary.hidden?'▦ Ver conteúdos salvos por categoria':'Ocultar biblioteca por categoria';
 },'secondary small-button');
 organizerToggle.classList.add('library-organizer-toggle');
 const organizedLibrary=el('div','organized-library');organizedLibrary.hidden=true;
 const grouped=new Map();
 data.forEach(c=>{const key=c.content_type||'external';if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(c)});
 const organizedLabels={study:'Estudos bíblicos',devotional:'Devocionais',video:'Vídeos',sermon:'Pregações',music:'Músicas',bible_reading:'Leituras bíblicas',external:'Artigos, reflexões e links'};
 Object.entries(organizedLabels).forEach(([key,label])=>{
  const entries=grouped.get(key)||[];if(!entries.length)return;
  const section=el('details','organized-category'),heading=el('summary','',label+' · '+entries.length),list=el('div','organized-category-list');
  entries.forEach(c=>{
   const row=el('article','organized-content-row'),info=el('div','organized-content-info');
   info.append(el('strong','',c.title),el('small','',c.published?'Publicado':'Rascunho'));
   if(c.summary)info.append(el('p','',c.summary));
   row.append(info);
   if(c.external_url){const link=el('a','organized-content-link','Abrir conteúdo');link.href=c.external_url;link.target='_blank';link.rel='noopener noreferrer';row.append(link)}
   list.append(row);
  });
  section.append(heading,list);organizedLibrary.append(section);
 });
 box.append(organizerToggle,organizedLibrary);
 data.forEach(c=>{
  const actions=[
   btn('Editar',async()=>{
    try{
     const {data:full,error}=await db.from('spiritual_contents').select('title,summary,content_type,body,external_url,published').eq('id',c.id).single();
     if(error)throw error;
     const title=prompt('Título:',full.title);if(title===null)return;
     const summary=prompt('Resumo / referência:',full.summary||'');if(summary===null)return;
     const body=prompt('Conteúdo / reflexão:',full.body||'');if(body===null)return;
     const url=prompt('Link externo (opcional):',full.external_url||'');if(url===null)return;
     const type=prompt('Tipo: study, devotional, video, sermon, music, bible_reading ou external',full.content_type);if(type===null)return;
     if(!['study','devotional','video','sermon','music','bible_reading','external'].includes(type))throw new Error('Tipo inválido.');
     const {error:up}=await db.from('spiritual_contents').update({title:title.trim(),summary:summary.trim()||null,body:body.trim()||null,external_url:url.trim()||null,content_type:type}).eq('id',c.id);
     if(up)throw up;
     await loadSpiritual();
    }catch(e){alert('Não foi possível editar: '+e.message)}
   })
  ];
  const moveSelect=el('select','category-move-select');
  types.forEach(([value,label])=>moveSelect.add(new Option(label,value)));
  moveSelect.value=c.content_type;
  moveSelect.classList.add('category-move-select');
  moveSelect.setAttribute('aria-label','Categoria de '+c.title);
  moveSelect.addEventListener('change',async()=>{
   const next=moveSelect.value;if(next===c.content_type)return;
   const label=labels[next]||next;
   if(!confirm('Mudar "'+c.title+'" para '+label+'?')){moveSelect.value=c.content_type;return}
   moveSelect.disabled=true;
   try{
    const {error:up}=await db.from('spiritual_contents').update({content_type:next}).eq('id',c.id);
    if(up)throw up;
    await loadSpiritual();msg('spiritual-message','Categoria atualizada para '+label+'.');
   }catch(e){alert('Não foi possível mudar a categoria: '+e.message);moveSelect.value=c.content_type;moveSelect.disabled=false}
  });
  actions.push(moveSelect);
  actions.push(
   btn(c.published?'Ocultar':'Publicar',async()=>{const {error}=await db.from('spiritual_contents').update({published:!c.published}).eq('id',c.id);if(error)return alert(error.message);await loadSpiritual()}),
   btn('Excluir',async()=>{if(!confirm('Excluir conteúdo?'))return;const {error}=await db.from('spiritual_contents').delete().eq('id',c.id);if(error)return alert(error.message);await loadSpiritual()})
  );
  item(box,c.title,(labels[c.content_type]||c.content_type)+' · '+(c.published?'Publicado':'Rascunho')+(c.summary?' · '+c.summary:''),actions);
 });
}
async function loadContentViews(){const {data,error}=await db.from('content_views').select('content_id,spiritual_contents(title,content_type)').order('viewed_at',{ascending:false}).limit(5000);if(error)throw error;const stats=new Map();(data||[]).forEach(v=>{if(!stats.has(v.content_id))stats.set(v.content_id,{title:v.spiritual_contents?.title||'Conteúdo',type:v.spiritual_contents?.content_type||'',views:0});stats.get(v.content_id).views++});const box=$('content-views-list');box.replaceChildren();const top=[...stats.values()].sort((a,b)=>b.views-a.views).slice(0,10);if(!top.length){box.textContent='As visualizações aparecerão quando os jovens abrirem os conteúdos.';return}top.forEach((x,i)=>item(box,(i+1)+'. '+x.title,x.type+' · '+x.views+' visualizaç'+(x.views===1?'ão':'ões')))}
function cleanContentText(value){
 const original=String(value||'').replace(/\r/g,'').trim();
 if(!original)return '';
 const lines=original.split('\n');
  const promo=/(compre\s+(agora|já|hoje)|adquira\s+(agora|já)|cupom|código\s+de\s+desconto|desconto\s+de\s+\d+\s*%|oferta\s+(imperdível|por tempo)|promoção\s+(imperdível|especial)|acesse\s+(nossa|minha)\s+loja|visite\s+(nossa|minha)\s+loja|link\s+de\s+afiliado|conteúdo\s+patrocinado|publicidade|patrocinado|apoie\s+(nosso|este|o)\s+trabalho|doe\s+(agora|r\$)|doação|faça\s+uma\s+doação|contribua\s+(agora|hoje|com)|contribuição\s+(mensal|financeira|voluntária)|ajude\s+a\s+manter|ajude-nos\s+a\s+manter|nos\s+ajude\s+a\s+continuar|seja\s+um\s+apoiador|torne-se\s+apoiador|apoie\s+este\s+projeto|pix\s+para\s+apoio|matricule-se\s+(agora|já)|checkout|carrinho\s+de\s+compras|produto\s+recomendado|seja\s+membro|clique\s+no\s+link\s+para\s+comprar|sabemos\s+que\s+seu\s+tempo\s+é\s+precioso|sua\s+doação|doação\s+é\s+essencial|a\s+maioria\s+dos\s+leitores\s+não\s+contribui|sua\s+oferta\s+faz\s+diferença|sua\s+contribuição\s+nos\s+mantém|apoie\s+o\s+bíbliaon|torne\s+a\s+bíblia\s+acessível|os\s+anúncios\s+ajudam|assine\s+o\s+plus|plus\s+também\s+no\s+app|pessoas\s+já\s+apoiam|anuncie\s+aqui|anúncio\s+publicitário|veja\s+este\s+anúncio|conteúdo\s+promocional)/i;
 const socialOnly=/^(https?:\/\/)?(www\.)?(instagram\.com|facebook\.com|tiktok\.com|twitter\.com|x\.com|threads\.net|patreon\.com|apoia\.se)\b/i;
  const cta=/^(siga|me siga|nos siga|inscreva-se no canal|ative o sininho|compartilhe e curta|curta e compartilhe|deixe seu like|ative as notificações|acompanhe nossas redes|seja parte da transformação|cresça conosco)\b/i;
 const seen=new Set(),kept=[];
 for(const raw of lines){
  const line=raw.trim();
  if(!line){if(kept.length&&kept[kept.length-1]!=='')kept.push('');continue}
  const pageLink=/^(veja:|conheça mais sobre|saiba mais sobre|leia também:|veja também:|conteúdos relacionados:|artigos relacionados:)/i;
   if(promo.test(line)||socialOnly.test(line)||cta.test(line)||pageLink.test(line))continue;
  const key=line.toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
  if(seen.has(key))continue;
  seen.add(key);kept.push(raw);
 }
 return kept.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
function cleanVideoDescription(value){return cleanContentText(value);}
async function inspectSource(source,container){
 container.replaceChildren(el('p','helper-note','Analisando a fonte e procurando materiais individuais…'));
 try{
  const {data,error}=await db.functions.invoke('source-inspector',{body:{source_id:source.id}});
  if(error){
   let detail=error.message||'Falha ao consultar a função.';
   try{if(error.context?.json){const payload=await error.context.json();detail=payload.error||payload.message||detail}}catch{}
   throw new Error(detail);
  }
  if(!data?.success)throw new Error(data?.error||'Não foi possível analisar o link.');
  container.replaceChildren();
  const items=Array.isArray(data.items)?data.items:[];
  const labels={study:'Estudo bíblico',devotional:'Devocional',sermon:'Pregação',bible_reading:'Leitura bíblica',video:'Vídeo',external:'Artigo / reflexão'};
  const groups=[{label:'Estudos bíblicos',types:['study']},{label:'Devocionais',types:['devotional']},{label:'Reflexões e artigos',types:['external']},{label:'Pregações',types:['sermon']},{label:'Leituras bíblicas',types:['bible_reading']},{label:'Vídeos',types:['video']}];
  const classify=entry=>{if(labels[entry.kind])return entry.kind;const v=(String(entry.title||'')+' '+String(entry.description||'')+' '+String(entry.body||'')+' '+String(entry.url||'')).toLowerCase();if(/youtube|youtu\.be|\.mp4|vídeo|video/.test(v))return 'video';if(/estudo bíblico|estudo biblico|estudo sobre|estudo de /.test(v))return 'study';if(/devocional|devocional diário/.test(v))return 'devotional';if(/pregação|pregacao|sermão|sermao/.test(v))return 'sermon';if(/plano de leitura|leitura bíblica|leitura biblica/.test(v))return 'bible_reading';return 'external'};
  const heading=el('div','source-results-heading');heading.append(el('strong','','Materiais individuais encontrados'),el('span','',items.length+' item'+(items.length===1?'':'s')));container.append(heading);if(data.kind)container.append(el('p','source-detected-badge','Formato identificado: '+data.kind));
  if(data.message)container.append(el('p','source-results-description',data.message));
  if(!items.length){container.append(el('p','source-empty-results','Não encontrei materiais individuais acessíveis nesta fonte. Você ainda pode cadastrar um conteúdo manualmente.'));return}
  const filterWrap=el('div','source-filter-row'),filterLabel=el('label','','Mostrar categoria'),filter=el('select','source-filter');
  [['all','Todas as categorias'],...Object.entries(labels).map(([v,l])=>[v,l])].forEach(([v,l])=>{const o=el('option','',l);o.value=v;filter.append(o)});filterLabel.append(filter);filterWrap.append(filterLabel);
  const selected=new Set(),cards=[],selectionBar=el('div','source-selection-bar'),count=el('span','source-selection-count','0 selecionados');
  const selectAll=btn('Selecionar todos',()=>{cards.filter(x=>filter.value==='all'||x.kind===filter.value).forEach(x=>{x.check.checked=true;selected.add(x.index)});count.textContent=selected.size+' selecionado(s)'});
  const clear=btn('Limpar seleção',()=>{cards.forEach(x=>x.check.checked=false);selected.clear();count.textContent='0 selecionados'});
  const saveSelected=btn('Importar selecionados',async()=>{
   const chosen=cards.filter(x=>selected.has(x.index));if(!chosen.length){alert('Selecione pelo menos um material.');return}
   saveSelected.disabled=true;saveSelected.textContent='Importando…';let saved=0,failed=[];
   try{const user=await currentUser();for(const x of chosen){const entry=x.entry,body=cleanContentText(entry.body)||(x.kind==='video'?'Vídeo externo: '+String(entry.title||'Vídeo')+'\nLink original: '+String(entry.url||source.source_url):'');if(!body){failed.push((entry.title||'Material')+' (texto integral indisponível)');continue}
    const {error}=await db.from('spiritual_contents').insert({title:String(entry.title||'Conteúdo da fonte').slice(0,180),summary:String(x.descriptionForImport||entry.description||body.slice(0,450)).slice(0,1800),content_type:x.kind,body:body.slice(0,16000),external_url:entry.url||source.source_url,source_id:source.id,audience:'all',published:false,created_by:user.id});
    if(error)failed.push((entry.title||'Conteúdo')+': '+error.message);else{saved++;selected.delete(x.index);x.check.checked=false;x.card.classList.add('source-saved-card')}
   }count.textContent=selected.size+' selecionado(s)';await loadSources();await loadSpiritual();alert(saved+' conteúdo(s) importado(s) como rascunho.'+(failed.length?' Não importados: '+failed.join(' | '):''))}
   catch(e){alert('Falha ao importar: '+e.message)}finally{saveSelected.disabled=false;saveSelected.textContent='Importar selecionados'}
  },'primary small-button');
  selectionBar.append(count,selectAll,clear,saveSelected);container.append(filterWrap,selectionBar);
  groups.forEach(group=>{const matching=items.map((entry,index)=>({entry,index,kind:classify(entry)})).filter(x=>group.types.includes(x.kind));if(!matching.length)return;
   const section=el('details','source-result-group');section.open=group.types.includes('video')||group.types.includes('study');const summary=el('summary','source-result-group-summary');summary.append(el('strong','',group.label),el('span','',matching.length+' item'+(matching.length===1?'':'s')));section.append(summary);const list=el('div','source-inspection-results');
   matching.forEach(({entry,index,kind})=>{const card=el('article','source-inspection-card'),top=el('div','source-card-title-row'),check=el('input','source-select-checkbox'),descriptionForImport=cleanContentText(entry.description);check.type='checkbox';check.setAttribute('aria-label','Selecionar '+(entry.title||'material'));check.addEventListener('change',()=>{if(check.checked)selected.add(index);else selected.delete(index);count.textContent=selected.size+' selecionado(s)'});
    top.append(check,el('strong','',entry.title||'Conteúdo sem título'));card.append(top,el('span','source-item-type-chip',labels[kind]||'Conteúdo'));if(kind==='video'&&entry.thumbnail){const thumb=el('img','source-video-thumbnail');thumb.src=entry.thumbnail;thumb.alt='Capa do vídeo';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';card.append(thumb)}card.append(el('p','source-item-meta',(entry.body?'Texto disponível para leitura':'Texto integral não recuperado')+(entry.duration?' · '+entry.duration:'')));
    if(entry.found_from)card.append(el('p','source-item-meta','Encontrado na descrição de: '+entry.found_from));if(descriptionForImport)card.append(el('p','source-result-description-preview',descriptionForImport));const preview=el('div','source-content-preview'),body=String(entry.body||'').trim();preview.textContent=body?body.slice(0,5000)+(body.length>5000?'…':''):'A fonte não disponibilizou o texto integral para leitura automática.';
    const previewDetails=el('details','source-preview-details'),previewSummary=el('summary','','Ler prévia do conteúdo');previewDetails.append(previewSummary,preview);card.append(previewDetails);
    if(kind==='video'){const embedUrl=youtubeEmbedUrl(entry.url||'');if(embedUrl){const playerWrap=el('details','source-video-player-details'),playerSummary=el('summary','','Assistir vídeo aqui');playerWrap.append(playerSummary);playerWrap.addEventListener('toggle',()=>{if(playerWrap.open&&!playerWrap.querySelector('iframe')){const frame=el('iframe','source-video-player');frame.src=embedUrl;frame.title=entry.title||'Vídeo';frame.loading='lazy';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.allowFullscreen=true;playerWrap.append(frame)}});card.append(playerWrap)}}
    const url=el('a','content-source-link','Abrir conteúdo original');url.href=entry.url||source.source_url;url.target='_blank';url.rel='noopener noreferrer';card.append(url);list.append(card);cards.push({entry,index,kind,check,card,descriptionForImport});
   });section.append(list);container.append(section)
  });
  filter.addEventListener('change',()=>cards.forEach(x=>x.card.hidden=filter.value!=='all'&&x.kind!==filter.value));
  container.append(el('p','helper-note','Os materiais selecionados serão importados como rascunhos. A publicação continua dependendo da aprovação da liderança.'));
 }catch(e){container.replaceChildren(el('strong','source-inspection-error','Não foi possível analisar este link'),el('p','',e.message||'Erro desconhecido.'),el('p','helper-note','Confira se o link é público e permite consulta automatizada.'))}
}
async function loadSources(){
 const {data,error}=await db.from('content_sources').select('id,name,description,source_url,content_type,active,auto_publish,daily_verse_enabled,auto_sync,sync_interval_hours,last_synced_at,created_at').order('created_at',{ascending:false});if(error)throw error;
 const box=$('sources-list');box.replaceChildren();if(!data?.length){box.textContent='Nenhuma fonte cadastrada ainda.';return}
 const directoryTools=el('div','source-directory-tools'),search=el('input','source-directory-search'),category=el('select','source-directory-filter');search.type='search';search.placeholder='Buscar por nome, site ou endereço…';search.setAttribute('aria-label','Buscar fontes cadastradas');
 [['all','Todas as fontes'],['bible','Fontes bíblicas'],['video','Canais e vídeos'],['rss','Feeds RSS / Atom'],['external','Sites e páginas']].forEach(([v,l])=>{const o=el('option','',l);o.value=v;category.append(o)});directoryTools.append(search,category);box.append(directoryTools);
 const directoryGroups=[{key:'bible',label:'Fontes bíblicas e versículo do dia'},{key:'video',label:'Canais e vídeos'},{key:'rss',label:'Feeds e atualizações'},{key:'external',label:'Sites e páginas'}],groupLists=new Map(),directoryCards=[];
 directoryGroups.forEach(g=>{const section=el('section','source-directory-group'),head=el('div','source-directory-group-heading');head.append(el('strong','',g.label),el('span','source-directory-group-count','0 fontes'));const list=el('div','source-directory-group-list');list.dataset.group=g.key;section.append(head,list);box.append(section);groupLists.set(g.key,{section,list,count:head.lastElementChild,total:0})});
 const urlCounts=new Map();(data||[]).forEach(s=>{const key=String(s.source_url||'').trim();if(key)urlCounts.set(key,(urlCounts.get(key)||0)+1)});
 const typeNames={bible:'Fonte bíblica',video:'Vídeos',rss:'Feed RSS / Atom',external:'Site ou página'};
 const purpose=s=>{
  let u;try{u=new URL(String(s.source_url||''))}catch{return 'Endereço inválido — este cadastro precisa ser corrigido'}
  const h=u.hostname.toLowerCase(),p=u.pathname.toLowerCase();
  if(s.daily_verse_enabled)return 'Versículo do Dia · fonte automática';
  if(/bibliaon\.com/.test(h)&&/versiculo_do_dia/.test(p))return 'Versículo do Dia · fonte cadastrada, automação desligada';
  if(/bibliaon\.com/.test(h)&&/estudos_biblicos/.test(p))return 'Estudos bíblicos';
  if(/bibliaon\.com/.test(h)&&/devocional/.test(p))return 'Devocionais';
  if(/bibliaon\.com/.test(h))return 'Conteúdos bíblicos do Bíbliaon';
  if(/youtube\.com|youtu\.be/.test(h))return /\/(@|channel\/|c\/|user\/)/.test(p)?'Canal do YouTube · catálogo de vídeos':'Vídeo ou página do YouTube';
  if(/midvash\.com/.test(h))return 'API de versículo diário';
  return detectSourceFormat(s.source_url).label;
 };
 const displayName=s=>{
  let host='';try{host=new URL(s.source_url).hostname.replace(/^www\./,'')}catch{}
  if(s.daily_verse_enabled||(/bibliaon\.com/.test(host)&&/versiculo_do_dia/.test(s.source_url)))return 'Bíbliaon — Versículo do Dia';
  if(/bibliaon\.com/.test(host)&&/estudos_biblicos/.test(s.source_url))return 'Bíbliaon — Estudos bíblicos';
  if(/bibliaon\.com/.test(host)&&/devocional/.test(s.source_url))return 'Bíbliaon — Devocionais';
  if(/youtube\.com|youtu\.be/.test(host)){let channel='Canal';try{const u=new URL(s.source_url),handle=u.pathname.startsWith('/@')?u.pathname.slice(2).split('/')[0]:'';if(handle)channel=decodeURIComponent(handle).replace(/[-_]+/g,' ');else if(s.name&&s.name!=='www.youtube.com')channel=s.name}catch{}return 'YouTube — '+channel+(s.content_type==='video'?' · Vídeos':' · Estudos e materiais')}
  return s.name&&s.name!==host&&s.name!=='www.'+host?s.name:(host||'Fonte sem endereço');
 };
 (data||[]).forEach(s=>{
  const actions=[];
  const groupKey=s.daily_verse_enabled||s.content_type==='bible'?'bible':s.content_type==='video'?'video':s.content_type==='rss'?'rss':'external';const group=groupLists.get(groupKey);group.total++;
  const row=item(group.list,displayName(s),'',actions);
  row.classList.add('source-directory-card');
  const info=row.firstElementChild;
  const role=el('p','source-purpose-label',purpose(s));info.append(role);
  const rawUrl=String(s.source_url||'').trim();
  let validUrl=false;try{const u=new URL(rawUrl);validUrl=(u.protocol==='https:'||u.protocol==='http:')&&!!u.hostname}catch{}
  const address=el(validUrl?'a':'p','source-address',validUrl?rawUrl:'Endereço salvo inválido ou incompleto.');
  if(validUrl){address.href=rawUrl;address.target='_blank';address.rel='noopener noreferrer';address.title='Abrir esta fonte em uma nova aba'}
  info.append(address);
  if(!validUrl){
   actions.push(btn('Excluir cadastro inválido',async()=>{
    if(!confirm('Excluir este cadastro inválido de Fontes confiáveis? Os conteúdos já importados, se houver, não serão apagados.'))return;
    const {error}=await db.from('content_sources').delete().eq('id',s.id).eq('source_url',rawUrl);
    if(error)return alert('Não foi possível excluir: '+error.message);
    await loadSources();
   },'source-delete-button'));
   actions.forEach(action=>row.lastElementChild.append(action));
   return;
  }

  const tags=el('div','source-status-tags');
  const tag=(label,cls='')=>{const t=el('span','source-status-tag '+cls,label);tags.append(t)};
  tag(s.active?'Ativa':'Desativada',s.active?'is-active':'');
  tag('Tipo: '+(typeNames[s.content_type]||s.content_type||'Não definido'));
  if(s.daily_verse_enabled)tag('Alimenta o Versículo do Dia','is-highlight');
  else if(s.content_type==='bible'&&/versiculo_do_dia/.test(rawUrl))tag('Não alimenta o Versículo do Dia');
  tag(s.auto_publish?'Publicação automática ligada':'Publicação manual');
  if(s.content_type!=='bible')tag(s.auto_sync?'Busca automática ligada':'Busca automática desligada');
  if(s.content_type!=='bible')tag('Consulta: '+({6:'6 horas',12:'12 horas',24:'24 horas',48:'48 horas',168:'7 dias'}[s.sync_interval_hours||24]));
  const count=urlCounts.get(rawUrl)||0;if(count>1)tag('Mesmo endereço usado em '+count+' finalidades','is-highlight');
  if(s.last_synced_at)tag('Última consulta: '+fmt(s.last_synced_at));
  info.append(tags);
  if(s.description)info.append(el('p','source-description-note',s.description));
  actions.push(btn('Analisar conteúdo',async()=>{let panel=document.getElementById('inspect-'+s.id);if(!panel){panel=el('section','source-inspection-panel');panel.id='inspect-'+s.id;info.append(panel)}panel.hidden=false;await inspectSource(s,panel)}));
  if(s.content_type==='bible')actions.push(btn(s.daily_verse_enabled?'Pausar Versículo do Dia':'Usar no Versículo do Dia',async()=>{try{if(s.daily_verse_enabled){const {error}=await db.from('content_sources').update({daily_verse_enabled:false}).eq('id',s.id);if(error)throw error;alert('Atualização automática pausada para esta fonte.')}else{const {error:clearError}=await db.from('content_sources').update({daily_verse_enabled:false}).eq('daily_verse_enabled',true);if(clearError)throw clearError;const {error}=await db.from('content_sources').update({daily_verse_enabled:true,active:true}).eq('id',s.id);if(error)throw error;alert('Esta fonte agora alimenta o Versículo do Dia automaticamente.')}await loadSources()}catch(e){alert('Não foi possível alterar a automação: '+e.message)}}));
  if(s.content_type==='bible'&&s.daily_verse_enabled)actions.push(btn('Sincronizar agora',async()=>{try{const {data,error}=await db.functions.invoke('daily-verse-sync',{body:{source_id:s.id}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Falha na sincronização.');alert(data.message||'Sincronização concluída.');await loadDailyVerses();await loadSources()}catch(e){alert('Não foi possível sincronizar: '+e.message)}}));
  if(s.content_type!=='bible')actions.push(btn(s.auto_sync?'Desligar busca automática':'Ligar busca automática',async()=>{const {error}=await db.from('content_sources').update({auto_sync:!s.auto_sync,active:true}).eq('id',s.id);if(error)return alert(error.message);await loadSources()}));
  if(s.content_type!=='bible')actions.push(btn('Alterar frequência',async()=>{const raw=prompt('Consultar esta fonte a cada quantas horas? Use 6, 12, 24, 48 ou 168 (7 dias).',String(s.sync_interval_hours||24));if(raw===null)return;const hours=Number(raw);if(![6,12,24,48,168].includes(hours))return alert('Escolha 6, 12, 24, 48 ou 168 horas.');const {error}=await db.from('content_sources').update({sync_interval_hours:hours}).eq('id',s.id);if(error)return alert(error.message);await loadSources()}));
  actions.push(btn(s.auto_publish?'Desligar publicação automática':'Ligar publicação automática',async()=>{const {error}=await db.from('content_sources').update({auto_publish:!s.auto_publish}).eq('id',s.id);if(error)return alert(error.message);await loadSources()}));
  actions.push(btn('Editar fonte',async()=>{const name=prompt('Nome para identificar esta fonte:',s.name||'');if(name===null)return;const url=prompt('Endereço da fonte:',s.source_url);if(url===null)return;try{const parsed=parseAppUrl(url);const type=prompt('Tipo: bible, video, rss ou external',s.content_type||'external');if(type===null)return;if(!['bible','video','rss','external'].includes(type))throw new Error('Tipo inválido.');const {error}=await db.from('content_sources').update({name:name.trim()||parsed.hostname,source_url:url.trim(),content_type:type}).eq('id',s.id);if(error)throw error;await loadSources()}catch(e){alert('Não foi possível atualizar a fonte: '+e.message)}}));
  actions.push(btn(s.active?'Desativar fonte':'Ativar fonte',async()=>{const {error}=await db.from('content_sources').update({active:!s.active}).eq('id',s.id);if(error)return alert(error.message);await loadSources()}));
  actions.unshift(btn('Excluir fonte',async()=>{if(!confirm('Excluir esta fonte de Fontes confiáveis?\n\nSomente o cadastro do link será removido. Os estudos, devocionais e vídeos já importados continuarão na biblioteca.'))return;const {error}=await db.from('content_sources').delete().eq('id',s.id);if(error)return alert('Não foi possível excluir a fonte: '+error.message);await loadSources()} ,'source-delete-button'));
  actions.forEach(action=>row.lastElementChild.append(action));
  directoryCards.push({row,searchText:[displayName(s),s.name,s.description,s.source_url,purpose(s)].join(' ').toLowerCase(),groupKey});
 });
 groupLists.forEach(g=>{g.count.textContent=g.total+' fonte'+(g.total===1?'':'s');if(!g.total)g.section.hidden=true});
 const applyDirectoryFilter=()=>{const term=search.value.trim().toLowerCase(),kind=category.value;directoryCards.forEach(x=>{x.row.hidden=(kind!=='all'&&x.groupKey!==kind)||!!term&&!x.searchText.includes(term)});groupLists.forEach(g=>{g.section.hidden=!Array.from(g.list.children).some(row=>!row.hidden)})};
 search.addEventListener('input',applyDirectoryFilter);category.addEventListener('change',applyDirectoryFilter);
 const {data:drafts,error:de}=await db.from('spiritual_contents').select('id,title,summary,content_type,body,created_at').eq('published',false).neq('content_type','verse').order('created_at',{ascending:false}).limit(40);if(de)throw de;
 const pending=$('source-pending-list');pending.replaceChildren();if(!drafts?.length)pending.textContent='Nenhum rascunho aguardando revisão.';
 (drafts||[]).forEach(d=>item(pending,d.title,d.content_type+' · '+new Date(d.created_at).toLocaleDateString('pt-BR')+' · '+(d.summary||'Sem resumo'),[btn('Publicar',async()=>{if(!confirm('Publicar este conteúdo para os jovens?'))return;const {error}=await db.from('spiritual_contents').update({published:true}).eq('id',d.id);if(error)return alert(error.message);await loadSources();await loadSpiritual()}),btn('Excluir',async()=>{if(!confirm('Excluir este rascunho?'))return;const {error}=await db.from('spiritual_contents').delete().eq('id',d.id);if(error)return alert(error.message);await loadSources();await loadSpiritual()})]));
}
async function loadContacts(){
 const {data,error}=await db.from('leader_contacts').select('id,name,role_label,whatsapp,active').order('sort_order').order('name');if(error)throw error;
 const box=$('contacts-list');box.replaceChildren();if(!data.length)box.textContent='Nenhum contato cadastrado.';
 data.forEach(c=>item(box,c.name,(c.role_label||'Liderança')+' · '+(c.whatsapp||'Sem WhatsApp'),[btn(c.active?'Desativar':'Ativar',async()=>{const {error}=await db.from('leader_contacts').update({active:!c.active}).eq('id',c.id);if(error)return alert(error.message);await loadContacts()}),btn('Excluir',async()=>{if(!confirm('Excluir contato?'))return;const {error}=await db.from('leader_contacts').delete().eq('id',c.id);if(error)return alert(error.message);await loadContacts()})]));
}

async function administratorAction(payload){
 const {data,error}=await db.functions.invoke('manage-administrators',{body:payload});
 if(error)throw error;
 if(!data?.success)throw new Error(data?.error||'Não foi possível concluir a ação.');
 return data;
}
async function loadAdministrators(){
 const box=$('administrators-list');if(!box)return;
 box.textContent='Carregando…';
 try{
  const data=await administratorAction({action:'list'});box.replaceChildren();
  const adminSelect=$('administrator-link-user'),participantSelect=$('administrator-link-participant');
  if(adminSelect){adminSelect.replaceChildren();const placeholder=el('option','','Selecione o administrador');placeholder.value='';adminSelect.append(placeholder)}
  if(participantSelect){participantSelect.replaceChildren();const placeholder=el('option','','Selecione o participante');placeholder.value='';participantSelect.append(placeholder)}
  if(!data.members?.length){box.textContent='Nenhum administrador cadastrado.';return}
  data.members.forEach(member=>{
   const row=el('article','administrator-row'),details=el('div','administrator-details');
   details.append(el('strong','',member.email));
   details.append(el('small','',member.is_owner?'Administrador principal · controle exclusivo': 'Administrador ativo'+(member.participant?' · vinculado a '+member.participant.display_name:'')));
   row.append(details);
   if(!member.is_owner&&member.active){
    const remove=btn('Remover acesso',async()=>{
     if(!confirm('Remover o acesso administrativo de '+member.email+'? A conta pessoal não será apagada.'))return;
     remove.disabled=true;
     try{await administratorAction({action:'remove',user_id:member.user_id});await loadAdministrators()}
     catch(e){alert(e.message);remove.disabled=false}
    },'secondary small-button');
    row.append(remove);
   }
   if(member.participant){
    const unlink=btn('Desvincular participante',async()=>{
     if(!confirm('Desvincular '+member.participant.display_name+' desta conta administrativa?'))return;
     unlink.disabled=true;
     try{await administratorAction({action:'unlink_participant',user_id:member.user_id});await loadAdministrators()}
     catch(e){alert(e.message);unlink.disabled=false}
    },'secondary small-button');
    row.append(unlink);
   }
   box.append(row);
   if(adminSelect){const option=el('option','',member.email+(member.participant?' — '+member.participant.display_name:''));option.value=member.user_id;adminSelect.append(option)}
  });
  (data.participants||[]).forEach(person=>{
   const option=el('option','',person.display_name+' · '+(person.participant_type==='child'?'Criança':'Jovem')+(person.auth_user_id?' (já vinculado)':''));option.value=person.id;
   if(person.auth_user_id)option.disabled=true;
   participantSelect?.append(option);
  });
 }catch(e){box.textContent='Não foi possível carregar: '+e.message}
}
$('administrator-invite-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]');
 const email=$('administrator-email').value.trim(),password=$('administrator-password').value;
 if(password.length<8){msg('administrator-message','A senha precisa ter pelo menos 8 caracteres.');return}
 button.disabled=true;msg('administrator-message','Criando acesso administrativo…');
 try{
  const result=await administratorAction({action:'create',email,password});
  msg('administrator-message',result.created?'Administrador criado! Compartilhe o e-mail e a senha diretamente com a pessoa.':result.existing?'A conta já existia; o acesso administrativo foi liberado e a senha atual foi mantida.':'Acesso administrativo liberado.');
  form.reset();await loadAdministrators();
 }catch(error){msg('administrator-message',error.message)}
 finally{button.disabled=false}
});
$('administrators-refresh')?.addEventListener('click',()=>loadAdministrators());
$('administrator-link-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),userId=$('administrator-link-user').value,participantId=$('administrator-link-participant').value;
 if(!userId||!participantId)return msg('administrator-link-message','Escolha o administrador e o participante.');
 button.disabled=true;msg('administrator-link-message','Salvando vínculo…');
 try{const result=await administratorAction({action:'link_participant',user_id:userId,participant_id:participantId});msg('administrator-link-message','Vínculo salvo: '+result.participant.display_name+' poderá ser acessado por essa conta administrativa.');form.reset();await loadAdministrators();if(state.adminUser?.id===userId){const switchButton=$('admin-participant-open');if(switchButton){switchButton.hidden=false;switchButton.textContent='Área do participante ↗'}}}
 catch(error){msg('administrator-link-message',error.message)}
 finally{button.disabled=false}
});


document.querySelectorAll('.nav-tab[data-view]').forEach(b=>b.addEventListener('click',()=>showSection(b.dataset.view).catch(e=>alert(e.message))));
$('admin-back-overview')?.addEventListener('click',()=>{const menu=$('admin-fab-menu'),button=$('admin-back-overview');if(!menu||!button)return;const opening=menu.hidden;menu.hidden=!opening;button.setAttribute('aria-expanded',String(opening));button.classList.toggle('is-open',opening);});
$('admin-return-overview')?.addEventListener('click',()=>showSection('overview').catch(e=>alert(e.message)));
$('admin-fab-menu')?.querySelectorAll('.nav-tab[data-view]').forEach(b=>b.addEventListener('click',()=>{$('admin-fab-menu').hidden=true;$('admin-back-overview')?.setAttribute('aria-expanded','false');$('admin-back-overview')?.classList.remove('is-open');if(b.dataset.view==='overview')window.scrollTo({top:0,behavior:'smooth'});}));
$('pastoral-period')?.addEventListener('change',()=>loadPastoralDashboard().catch(e=>msg('pastoral-message','Não foi possível atualizar: '+e.message)));
$('pastoral-report-month')?.addEventListener('change',()=>loadPastoralDashboard().catch(e=>msg('pastoral-message','Não foi possível atualizar o relatório: '+e.message)));
$('pastoral-report-export')?.addEventListener('click',exportPastoralMonthlyReport);
$('pastoral-refresh')?.addEventListener('click',()=>loadPastoralDashboard().catch(e=>msg('pastoral-message','Não foi possível atualizar: '+e.message)));

$('login-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;msg('login-message','Entrando…');try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await showAdmin(data.user)}catch(err){msg('login-message',err.message)}finally{b.disabled=false}});
$('share-app-button')?.addEventListener('click',shareSoifortesApp);
$('logout').addEventListener('click',async()=>{await db.auth.signOut();state.staff=null;state.adminUser=null;state.adminParticipantMode=false;$('dashboard-view').hidden=true;$('login-view').hidden=false});
$('admin-participant-open')?.addEventListener('click',async()=>{const button=$('admin-participant-open');button.disabled=true;try{const {data,error}=await db.functions.invoke('participant-portal',{body:{action:'admin_linked_profile'}});if(error)throw error;if(!data?.success||!data.linked||!data.participant)throw new Error(data?.error||'Nenhum participante está vinculado a esta conta.');state.adminParticipantMode=true;state.youthToken=null;state.youth=data.participant;await showYouth();$('youth-logout').textContent='Voltar à administração'}catch(e){alert(e.message)}finally{button.disabled=false}});
$('participant-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('button[type="submit"]');b.disabled=true;try{const {data,error}=await db.from('participants').insert({display_name:$('participant-name').value.trim(),participant_type:$('participant-type').value,guardian_name:$('participant-guardian').value.trim()||null,guardian_contact:$('participant-contact').value.trim()||null}).select('id').single();if(error)throw error;const groupIds=selectedGroupIds($('participant-groups-picker'));if(groupIds.length){const {error}=await db.from('participant_groups').insert(groupIds.map(group_id=>({participant_id:data.id,group_id})));if(error)throw error}$('new-code-box').hidden=true;if($('participant-create-access').checked){const {data:code,error:ce}=await db.functions.invoke('manage-participants',{body:{participant_id:data.id}});if(ce){let reason=ce.message;try{const payload=await ce.context?.json();if(payload?.error)reason=payload.error+(payload.missing?.length?' Faltando: '+payload.missing.join(', '):'')+(payload.detail?' ('+payload.detail+')':'')}catch{}throw new Error(reason)}if(!code?.success)throw new Error(code?.error||'Cadastro salvo, mas não foi possível gerar o código.');$('new-code-box').hidden=false;$('new-code').textContent=code.code;msg('participant-message','Cadastro salvo e código gerado. Entregue-o diretamente ao participante.')}else msg('participant-message','Cadastro salvo sem acesso ao app. Você poderá gerar o código depois.');form.reset();renderGroupPicker($('participant-groups-picker'),[]);await loadParticipants();await loadGroups();await dashboard()}catch(err){msg('participant-message',err.message)}finally{b.disabled=false}});
$('copy-code').addEventListener('click',()=>navigator.clipboard.writeText($('new-code').textContent).then(()=>msg('participant-message','Código copiado.')));
$('refresh-groups').addEventListener('click',()=>loadGroups().catch(e=>alert(e.message)));$('refresh-participants').addEventListener('click',()=>loadParticipants().catch(e=>alert(e.message)));
$('communication-type').addEventListener('change',()=>{const t=$('communication-type').value,eventType=['study','rehearsal','event'].includes(t);$('communication-event-fields').hidden=!eventType;$('ack-reminder-fields').hidden=eventType;if(t==='study')$('communication-repeat').value='7';if(t==='urgent')$('announcement-priority').value='urgent'});$('communication-event-fields').hidden=true;$('communication-type').dispatchEvent(new Event('change'));
$('calendar-prev')?.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);selectedCalendarDate=calendarDateKey(calendarMonth);loadCalendar().catch(e=>msg('calendar-message','Não foi possível carregar o calendário: '+e.message))});
$('calendar-next')?.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);selectedCalendarDate=calendarDateKey(calendarMonth);loadCalendar().catch(e=>msg('calendar-message','Não foi possível carregar o calendário: '+e.message))});
$('calendar-today')?.addEventListener('click',()=>{calendarMonth=new Date();selectedCalendarDate=calendarDateKey(new Date());loadCalendar().catch(e=>msg('calendar-message','Não foi possível carregar o calendário: '+e.message))});
$('close-attendance').addEventListener('click',()=>{$('attendance-panel').hidden=true;state.attendance=null});
$('save-attendance').addEventListener('click',async()=>{if(!state.attendance)return;try{const user=await currentUser(),rows=[...document.querySelectorAll('#attendance-list select')].map(s=>({session_id:state.attendance.id,participant_id:s.dataset.pid,status:s.value,recorded_by:user.id}));if(!rows.length)throw new Error('Não há participantes nesta chamada.');const {error}=await db.from('attendance_records').upsert(rows,{onConflict:'session_id,participant_id'});if(error)throw error;msg('attendance-message','Chamada salva com sucesso.');await loadAttendanceHistory();await loadCalendar()}catch(e){msg('attendance-message',e.message)}});
$('announcement-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]');button.disabled=true;try{const user=await currentUser(),type=$('communication-type').value,rec=getRecipients(),audience=rec.all?'all':'targeted',file=$('announcement-media').files?.[0],published=$('announcement-publish').value==='true',eventType=['study','rehearsal','event'].includes(type),reminderDays=[...document.querySelectorAll('[name="announcement-reminder"]:checked')].map(x=>Number(x.value));if(!rec.all&&!rec.groups.length&&!rec.participants.length)throw Error('Marque Todos, uma função ou pelo menos uma pessoa.');let starts=null;if(eventType){if(!$('communication-date').value)throw Error('Informe a data do estudo, ensaio ou evento.');starts=new Date($('communication-date').value+'T'+($('communication-time').value||'19:30')+':00').toISOString()}let media_url=null,media_type=null;if(file){if(file.size>50*1024*1024)throw Error('O arquivo deve ter no máximo 50 MB.');if(!['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'].includes(file.type))throw Error('Formato de mídia não permitido.');const path=Date.now()+'-'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),{error:upErr}=await db.storage.from('announcement-media').upload(path,file,{contentType:file.type,upsert:false});if(upErr)throw upErr;media_url=db.storage.from('announcement-media').getPublicUrl(path).data.publicUrl;media_type=file.type.startsWith('video/')?'video':'image'}const {data:post,error}=await db.from('announcements').insert({title:$('announcement-title').value.trim()||(type==='study'?'Estudo semanal':type==='urgent'?'Aviso urgente':'Comunicação da juventude'),body:$('announcement-body').value.trim()||(type==='study'?'Encontro semanal de estudo bíblico da juventude. Consulte a agenda para mais informações.':'Confira as informações desta comunicação.'),priority:type==='urgent'?'urgent':$('announcement-priority').value,audience,published,reminder_days:reminderDays,reminders_enabled:reminderDays.length>0,ack_reminders_enabled:!eventType&&$('announcement-ack-reminder').checked,publish_at:$('announcement-schedule').value?new Date($('announcement-schedule').value).toISOString():null,media_url,media_type,communication_type:type,event_starts_at:starts,event_location:$('communication-location').value.trim()||null,recurrence_interval_days:type==='study'?7:eventType?Number($('communication-repeat').value||0):0,created_by:user.id}).select('id').single();if(error)throw error;if(!rec.all){if(rec.groups.length){const {error}=await db.from('announcement_group_targets').insert(rec.groups.map(group_id=>({announcement_id:post.id,group_id})));if(error)throw error}if(rec.participants.length){const {error}=await db.from('announcement_participant_targets').insert(rec.participants.map(participant_id=>({announcement_id:post.id,participant_id})));if(error)throw error}}if(eventType&&published)await ensureSessionForAnnouncement({id:post.id,communication_type:type,event_starts_at:starts,event_location:$('communication-location').value.trim()||null,title:$('announcement-title').value.trim()||'Estudo semanal',body:$('announcement-body').value.trim()||'Encontro semanal de estudo bíblico da juventude.',audience,recurrence_interval_days:Number($('communication-repeat').value||0)});let pushFeedback='';if(published){const scheduledAt=$('announcement-schedule').value?new Date($('announcement-schedule').value).getTime():0;if(!scheduledAt||scheduledAt<=Date.now()){try{const {data:pushData,error:pushError}=await db.functions.invoke('daily-content-push',{body:{action:'send_announcement',announcement_id:post.id}});if(pushError||!pushData?.success)pushFeedback=' A publicação foi concluída, mas não foi possível enviar as notificações.';else if(pushData.skipped==='no_active_subscriptions')pushFeedback=' Aviso publicado, mas nenhum participante do público selecionado tem dispositivo inscrito para receber push.';else if(pushData.accepted>0)pushFeedback=' Notificações aceitas para '+pushData.accepted+' participante(s).';else if(pushData.skipped==='already_sent')pushFeedback=' As notificações deste aviso já haviam sido processadas.';else if(pushData.without_subscription>0)pushFeedback=' '+pushData.without_subscription+' participante(s) não têm dispositivo inscrito.'}catch(pushErr){console.warn('Falha no envio push do aviso',pushErr);pushFeedback=' A publicação foi concluída, mas o envio push falhou.'}}}form.reset();$('communication-type').dispatchEvent(new Event('change'));$('communication-event-fields').hidden=true;await loadTargets();msg('announcement-message',(type==='urgent'?'Aviso urgente publicado.':type==='notice'?'Comunicação publicada.':type==='study'?'Estudo semanal publicado e incluído na agenda.':type==='rehearsal'?'Ensaio publicado e incluído na agenda.':'Evento publicado e incluído na agenda.')+pushFeedback);await loadAnnouncements();await loadSessions();await dashboard()}catch(x){msg('announcement-message',x.message)}finally{button.disabled=false}});
function buildChatGPTPrompt({title='',snippet='',url='',source='',kind='conteúdo',theme='',type='',audience='jovens',material=''}={}){
 const labels={devotional:'devocional',study:'estudo bíblico',video:'avaliação de vídeo ou canal',bible_reading:'plano de leitura bíblica',sermon:'roteiro de mensagem',daily_verse:'versículo do dia'};
 return 'Você é meu assistente editorial para a juventude cristã IPR SOIFORTES. Ajude a avaliar e preparar este material em português brasileiro, com linguagem acolhedora, bíblica e adequada ao público.\\n\\nTarefa: '+(labels[type]||'organizar conteúdo')+'.\\nPúblico: '+audience+'.\\nTema: '+(theme||title||'sugira um enfoque apropriado')+'.\\n\\nMaterial encontrado (trate como fonte não verificada até conferir):\\nTítulo: '+title+'\\nTipo: '+kind+'\\nFonte: '+source+'\\nLink: '+url+'\\nDescrição: '+snippet+'\\n\\nConteúdo extraído, se disponível:\\n'+(material||'Não foi possível extrair o texto completo. Use somente os dados acima e informe as limitações.')+'\\n\\nFaça: 1) avalie se a fonte parece adequada e confiável, sem inventar verificações; 2) resuma o material; 3) sugira como usar com jovens; 4) aponte cuidados teológicos, direitos autorais ou informações que precisam ser conferidas; 5) prepare uma versão original em formato '+(labels[type]||'conteúdo')+'. Não invente versículos, vídeos, autores, citações ou links. Se faltar informação, diga claramente. Não publique nada; entregue um rascunho para revisão da liderança.';
}
async function copyText(text){
 if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return}
 const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();if(!ok)throw new Error('Não foi possível copiar automaticamente. Selecione e copie o texto manualmente.');
}
$('ai-discover').addEventListener('click',async()=>{
 const button=$('ai-discover'),box=$('ai-discovery-results'),theme=$('ai-theme').value.trim(),type=$('ai-content-type').value;
 button.disabled=true;box.replaceChildren();msg('ai-status','Pesquisando nas fontes confiáveis cadastradas…');
 try{
  const {data,error}=await db.functions.invoke('content-discovery',{body:{theme,content_type:type}});
  if(error){let message=error.message;try{const x=await error.context?.json();if(x?.error)message=x.error}catch{}throw new Error(message)}
  if(!data?.success)throw new Error(data?.error||'Não foi possível pesquisar.');
  box.append(el('h3','','O que encontrei'));
  if(!data.results?.length){box.append(el('p','muted',data.message||'Nenhum material encontrado.'));msg('ai-status','Pesquisa concluída. Tente outro tema ou cadastre mais fontes confiáveis.');return}
  box.append(el('p','helper-note',data.results.length+' materiais encontrados em '+data.source_count+' fontes cadastradas. '+(data.ai_available?'A IA avaliou a relevância e organizou as recomendações.':'A pesquisa encontrou materiais, mas a análise por IA não respondeu nesta tentativa.')));
  data.results.forEach(result=>{
   const card=el('article','ai-discovery-card'),title=el('h4','',result.title),snippet=el('p','',result.snippet||'Sem descrição pública disponível.'),meta=el('small','muted',(result.source_name||result.source_domain||'Fonte cadastrada')+' · '+(result.kind==='video'?'Vídeo/canal':result.kind==='feed'?'Feed atualizado':'Página'));
   const actions=el('div','ai-discovery-card-actions'),link=el('a','secondary small-button','Abrir fonte');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';
   const videoEmbed=result.kind==='video'?youtubeEmbedUrl(result.url):null;if(result.kind==='video'&&youtubeThumbnailUrl(result.url)){const thumb=el('img','source-video-thumbnail');thumb.src=youtubeThumbnailUrl(result.url);thumb.alt='Capa do vídeo';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';card.append(thumb)}if(videoEmbed){const player=el('details','source-video-player-details'),playerSummary=el('summary','','Assistir vídeo');player.append(playerSummary);player.addEventListener('toggle',()=>{if(player.open&&!player.querySelector('iframe')){const frame=el('iframe','source-video-player');frame.src=videoEmbed;frame.title=result.title;frame.loading='lazy';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;player.append(frame)}});card.append(player)}
   const more=el('details','content-more'),moreSummary=el('summary','','Ver análise e informações');more.append(moreSummary,el('p','content-full-text',result.snippet||'A fonte não forneceu uma descrição pública.'));if(result.ai_reason){const aiBox=el('div','ai-curation-note');aiBox.append(el('strong','','Avaliação da IA · '+(result.ai_score||0)+'/100'),el('p','',result.ai_reason));if(result.ai_suggested_use)aiBox.append(el('p','', 'Como usar: '+result.ai_suggested_use));if(result.ai_caution)aiBox.append(el('p','muted','Atenção: '+result.ai_caution));more.append(aiBox)}card.append(more);
   const saveDraft=btn('Salvar para revisão',async()=>{saveDraft.disabled=true;try{const user=await currentUser(),chosenType=result.kind==='video'?'video':type==='study'?'study':type==='devotional'?'devotional':'external';const {error}=await db.from('spiritual_contents').insert({title:result.title,summary:result.snippet||null,content_type:chosenType,body:result.snippet||null,external_url:result.url,audience:'all',published:false,created_by:user.id});if(error)throw error;saveDraft.textContent='Salvo nos rascunhos';saveDraft.disabled=true;msg('ai-status','Material salvo para revisão. Ele ainda não aparece para os jovens.')}catch(e){alert('Não foi possível salvar: '+e.message);saveDraft.disabled=false}},'secondary small-button');
   const use=btn('Analisar com IA',async()=>{use.disabled=true;use.textContent='Analisando…';try{const {data,error}=await db.functions.invoke('source-reader',{body:{url:result.url}});if(error)throw new Error(error.message||'Falha ao analisar');if(!data?.success)throw new Error(data?.error||'Não foi possível ler a fonte.');const analysis=el('div','ai-curation-note');analysis.append(el('strong','','Análise da IA'));analysis.append(el('p','',data.ai_analysis||'A IA não retornou uma análise nesta tentativa.'));if(data.ai_available)analysis.append(el('p','muted','Análise gerada a partir do conteúdo público acessível. Confira a fonte antes de usar.'));more.append(analysis);more.open=true;msg('ai-status',data.ai_available?'Análise concluída. Revise antes de salvar o material.':'A fonte foi lida, mas a IA não conseguiu analisar agora. '+(data.ai_analysis||''));}catch(e){msg('ai-status',e.message)}finally{use.disabled=false;use.textContent='Analisar com IA'}},'primary small-button');
   actions.append(link,use,saveDraft);card.append(meta,title,snippet,actions);box.append(card);
  });
  msg('ai-status','Pesquisa concluída. Abra uma fonte, salve para revisão ou copie o material para trabalhar com o ChatGPT. Nada é publicado automaticamente.');
 }catch(e){msg('ai-status',e.message)}finally{button.disabled=false}
});
$('ai-read-link').addEventListener('click',async()=>{const button=$('ai-read-link'),url=$('ai-reference-url').value.trim();if(!url){msg('ai-reference-status','Cole o link que deseja consultar.');return}button.disabled=true;msg('ai-reference-status','Lendo a fonte cadastrada…');try{const {data,error}=await db.functions.invoke('source-reader',{body:{url}});if(error){let message=error.message;try{const x=await error.context?.json();if(x?.error)message=x.error}catch{}throw new Error(message)}if(!data?.success)throw new Error(data?.error||'Não foi possível ler o link.');$('ai-reference-content').value=(data.title?'Título: '+data.title+'\n':'')+(data.author?'Autor/canal: '+data.author+'\n':'')+(data.text||'')+'\n\n--- ANÁLISE DA IA ---\n'+(data.ai_analysis||'A IA não retornou uma análise nesta tentativa.');msg('ai-reference-status',data.ai_available?'A IA analisou o material. Confira o resumo, a aplicação prática e os cuidados sugeridos.':(data.ai_analysis||'Material carregado; a análise por IA não ficou disponível agora.'))}catch(e){msg('ai-reference-status',e.message)}finally{button.disabled=false}});
$('ai-copy-prompt').addEventListener('click',async()=>{try{await copyText($('ai-reference-content').value.trim());msg('ai-reference-status','Material e análise copiados. Lembre-se de revisar antes de publicar.')}catch(e){msg('ai-reference-status',e.message)}});
async function loadDailyVerses(){
 const {data,error}=await db.from('spiritual_contents').select('id,title,summary,body,external_url,publish_date,verse_reference,source_id,published,content_sources(name)').eq('content_type','verse').order('publish_date',{ascending:false}).limit(120);if(error)throw error;
 const box=$('daily-verses-list');box.replaceChildren();if(!data?.length){box.textContent='Nenhum versículo preparado ainda.';return}
 data.forEach(v=>item(box,v.verse_reference||v.title,(new Date(v.publish_date+'T12:00:00').toLocaleDateString('pt-BR')+' · '+(v.published?'Publicado':'Rascunho')+' · '+(v.content_sources?.name||'Fonte cadastrada')),[btn(v.published?'Retirar publicação':'Publicar',async()=>{if(!v.published&&!confirm('Publicar o versículo para os jovens?'))return;const {error}=await db.from('spiritual_contents').update({published:!v.published}).eq('id',v.id);if(error)return alert(error.message);await loadDailyVerses()}),btn('Excluir',async()=>{if(!confirm('Excluir este versículo?'))return;const {error}=await db.from('spiritual_contents').delete().eq('id',v.id);if(error)return alert(error.message);await loadDailyVerses()})]));
}
$('spiritual-form').addEventListener('submit',async e=>{e.preventDefault();try{const user=await currentUser(),{error}=await db.from('spiritual_contents').insert({title:$('spiritual-title').value.trim(),summary:cleanContentText($('spiritual-summary').value)||null,content_type:$('spiritual-type').value,body:cleanContentText($('spiritual-body').value)||null,external_url:$('spiritual-url').value.trim()||null,published:$('spiritual-published').value==='true',created_by:user.id});if(error)throw error;e.currentTarget.reset();msg('spiritual-message','Conteúdo salvo.');await loadSpiritual()}catch(x){msg('spiritual-message',x.message)}});
$('source-url').addEventListener('input',updateDetectedSourceType);updateDetectedSourceType();
$('source-load-link').addEventListener('click',async()=>{
 const button=$('source-load-link'),url=$('source-url').value.trim(),box=$('source-link-results');
 if(!url){msg('source-message','Cole um link para carregar as informações.');$('source-url').focus();return}
 button.disabled=true;button.textContent='Carregando…';box.hidden=false;
 try{
  const parsed=parseAppUrl(url),host=parsed.hostname.toLowerCase(),user=await currentUser();
  let {data:source,error}=await db.from('content_sources').select('id,name,description,source_url,content_type,active,auto_publish,daily_verse_enabled,auto_sync,sync_interval_hours').eq('source_url',url).limit(1).maybeSingle();
  if(error)throw error;
  if(!source){
   const name=$('source-name').value.trim()||host;
   const {data:created,error:insertError}=await db.from('content_sources').insert({name,description:$('source-description').value.trim()||null,source_url:url,content_type:$('source-kind').value,active:true,auto_publish:false,auto_sync:false,sync_interval_hours:24,created_by:user.id}).select('id,name,description,source_url,content_type,active,auto_publish,daily_verse_enabled,auto_sync,sync_interval_hours').single();
   if(insertError)throw insertError;source=created;
  }
  await inspectSource(source,box);await loadSources();
  msg('source-message','Link carregado. Escolha os materiais encontrados abaixo.');
 }catch(error){box.replaceChildren(el('strong','source-inspection-error','Não foi possível carregar este link'),el('p','',error.message||'Erro desconhecido.'));msg('source-message',error.message||'Falha ao carregar o link.')}
 finally{button.disabled=false;button.textContent='Carregar informações do link'}
});
$('source-form').addEventListener('submit',async e=>{e.preventDefault();try{const user=await currentUser(),url=$('source-url').value.trim(),host=parseAppUrl(url).hostname.toLowerCase();const type=$('source-kind').value;const title=$('source-name').value.trim()||host;const {error}=await db.from('content_sources').insert({name:title,description:$('source-description').value.trim()||null,source_url:url,content_type:type,auto_publish:$('source-auto-publish').checked,auto_sync:$('source-auto-sync').checked,sync_interval_hours:Number($('source-sync-interval').value||24),created_by:user.id});if(error)throw error;e.currentTarget.reset();msg('source-message','Link salvo.');await loadSources()}catch(x){msg('source-message',x.message)}});
function normalizeWhatsApp(value){let digits=String(value||'').replace(/\D/g,'');if(digits.length===10||digits.length===11)digits='55'+digits;if(digits.length<12||digits.length>13||!digits.startsWith('55'))throw new Error('Informe o WhatsApp com código do Brasil, DDD e número. Ex.: 5511999999999.');return digits}
$('contact-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;try{const phone=normalizeWhatsApp($('contact-whatsapp').value);const {error}=await db.from('leader_contacts').insert({name:$('contact-name').value.trim(),role_label:$('contact-role').value.trim()||null,whatsapp:phone});if(error)throw error;e.currentTarget.reset();msg('contact-message','Contato salvo! O jovem poderá abrir uma conversa diretamente pelo WhatsApp.');await loadContacts()}catch(x){msg('contact-message',x.message)}finally{button.disabled=false}});
$('participant-login-form').addEventListener('submit',async e=>{e.preventDefault();try{const code=$('participant-code').value.trim(),{data,error}=await db.functions.invoke('participant-login',{body:{code}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Código inválido.');state.youthToken=data.session_token;state.youth=data.participant;sessionStorage.setItem('ipr_youth_token',state.youthToken);sessionStorage.setItem('ipr_youth_profile',JSON.stringify(state.youth));await showYouth()}catch(x){msg('participant-login-message',x.message)}});
async function youthCall(action,payload={}){const {data,error}=await db.functions.invoke('participant-portal',{body:{session_token:state.youthToken,admin_mode:state.adminParticipantMode,action,...payload}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Não foi possível carregar.');return data}
function updateYouthCommunityBadge(data){
 const button=document.querySelector('#youth-view [data-youth="community"]');if(!button)return;
 let badge=button.querySelector('.youth-community-new-badge');
 if(!badge){badge=el('span','youth-community-new-badge');badge.setAttribute('aria-hidden','true');button.append(badge)}
 const pending=(data?.polls||[]).filter(poll=>poll.my_vote==null||poll.my_vote==='').length;
 if(!pending){badge.remove();button.classList.remove('has-community-pending');button.setAttribute('aria-label','Comunidade');return}
 badge.hidden=false;badge.textContent=pending>9?'9+':String(pending);
 button.classList.add('has-community-pending');
 button.setAttribute('aria-label','Comunidade. '+pending+' enquete(s) aguardando seu voto.');
}
function renderYouthNoticeFloat(announcements=[],acknowledgements=[],animate=false){
 if(!state.youth||!$('youth-view')||$('youth-view').hidden)return;
 let dock=document.getElementById('youth-notice-float');
 if(!dock){
  dock=el('button','youth-notice-float');dock.id='youth-notice-float';dock.type='button';
  dock.setAttribute('aria-label','Abrir avisos');dock.setAttribute('title','Arraste pela tela para posicionar na lateral • Toque para abrir os avisos');
  dock.innerHTML='<span class="youth-notice-float-icon" aria-hidden="true">✦</span><span class="youth-notice-float-copy"><strong>Avisos</strong><small class="youth-notice-float-preview">Fique por dentro</small><em class="youth-notice-float-hint">Toque para ver todos</em></span><span class="youth-notice-float-card"><img class="youth-notice-float-thumb" alt="" hidden><span class="youth-notice-float-card-copy"><b class="youth-notice-float-card-title">Avisos da igreja</b><small class="youth-notice-float-card-body">Fique por dentro das novidades</small></span></span><b class="youth-notice-float-count" hidden></b>';
  const saved=(()=>{try{return JSON.parse(localStorage.getItem('ipr-youth-notice-position')||'null')}catch{return null}})();
  const initialSide=saved?.side==='left'?'left':'right';
  const initialTop=Number.isFinite(saved?.top)?saved.top:Math.round(innerHeight*.46);
  dock.dataset.dockSide=initialSide;
  const anchorDock=(side)=>{
   dock.style.setProperty('left',side==='left'?'0px':'auto','important');
   dock.style.setProperty('right',side==='right'?'0px':'auto','important');
  };
  anchorDock(initialSide);
  dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-156,initialTop))+'px','important');
  dock.classList.add('is-opening');requestAnimationFrame(()=>{dock.classList.add('is-ready');window.setTimeout(()=>dock.classList.remove('is-opening'),900)});
  document.body.append(dock);
  const dockToSide=(persist=true)=>{
   const rect=dock.getBoundingClientRect(),width=dock.offsetWidth||48,height=dock.offsetHeight||68;
   const side=rect.left+rect.width/2<innerWidth/2?'left':'right';
   const top=Math.max(88,Math.min(innerHeight-height-88,rect.top));
   dock.dataset.dockSide=side;
   anchorDock(side);
   dock.style.setProperty('top',top+'px','important');
   if(persist)try{localStorage.setItem('ipr-youth-notice-position',JSON.stringify({side,top}))}catch{}
  };
  let startX=0,startY=0,originX=0,originY=0,moved=false,dragging=false,suppressClickUntil=0,pointerId=null;
  const finish=event=>{
   if(!dragging||event&&pointerId!==null&&event.pointerId!==pointerId)return;
   dragging=false;pointerId=null;dock.classList.remove('is-dragging','is-pressed');
   if(moved){dockToSide(true);suppressClickUntil=Date.now()+550;}
  };
  dock.addEventListener('pointerdown',event=>{
   if(event.isPrimary===false||event.button!==0&&event.pointerType==='mouse')return;
   event.preventDefault();startX=event.clientX;startY=event.clientY;
   const rect=dock.getBoundingClientRect();originX=rect.left;originY=rect.top;
   moved=false;dragging=true;pointerId=event.pointerId;dock.classList.add('is-pressed');
  });
  window.addEventListener('pointermove',event=>{
   if(!dragging||event.pointerId!==pointerId)return;
   const dx=event.clientX-startX,dy=event.clientY-startY;
   if(Math.abs(dx)+Math.abs(dy)>5)moved=true;
   if(!moved)return;
   event.preventDefault();
   const left=Math.max(0,Math.min(innerWidth-dock.offsetWidth,originX+dx));
   const top=Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,originY+dy));
   dock.style.setProperty('left',left+'px','important');dock.style.setProperty('top',top+'px','important');dock.style.setProperty('right','auto','important');
   dock.classList.add('is-dragging');
  },{passive:false});
  window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
  const showAutoPeek=(duration=3800,manual=false)=>{
   if(dock.classList.contains('is-manually-open')&&!manual||dock.classList.contains('is-dragging'))return;
   if(manual)dock.classList.add('is-manually-open');
   window.clearTimeout(dock._peekTimer);
   const side=dock.dataset.dockSide||'right',baseTop=dock.getBoundingClientRect().top,wide=Math.min(258,innerWidth-24);
   dock.classList.toggle('opens-left',side==='right');dock.classList.toggle('opens-right',side==='left');
   anchorDock(side);
   dock.classList.add('is-peeking');
   window.clearTimeout(dock._peekTimer);
   dock._peekTimer=window.setTimeout(()=>{
    dock.classList.remove('is-peeking','opens-left','opens-right','is-manually-open','is-details-open');
    anchorDock(dock.dataset.dockSide||'right');
    dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,baseTop))+'px','important');
   },duration);
  };
  document.addEventListener('pointerdown',event=>{
   if(!dock.isConnected||!dock.classList.contains('is-peeking')||dock.contains(event.target))return;
   window.clearTimeout(dock._peekTimer);
   const side=dock.dataset.dockSide||'right',top=dock.getBoundingClientRect().top;
   dock.classList.remove('is-peeking','opens-left','opens-right','is-manually-open','is-details-open');
   dock.style.setProperty('left',side==='left'?'0px':'auto','important');
   dock.style.setProperty('right',side==='right'?'0px':'auto','important');
   dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,top))+'px','important');
  },true);
  dock.addEventListener('click',async event=>{
   if(Date.now()<suppressClickUntil||moved){event.preventDefault();event.stopImmediatePropagation();moved=false;return}
   event.preventDefault();
   if(!dock.classList.contains('is-peeking')){showAutoPeek(6500,true);dock.classList.add('is-details-open');return;}
   if(!dock.classList.contains('is-details-open')){
    window.clearTimeout(dock._peekTimer);
    dock.classList.add('is-details-open','is-manually-open');
    dock._peekTimer=window.setTimeout(()=>{
     const side=dock.dataset.dockSide||'right',top=dock.getBoundingClientRect().top;
     dock.classList.remove('is-peeking','opens-left','opens-right','is-manually-open','is-details-open');
     dock.style.setProperty('left',side==='left'?'0px':'auto','important');
     dock.style.setProperty('right',side==='right'?'0px':'auto','important');
     dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,top))+'px','important');
    },6500);
    return;
   }
   window.clearTimeout(dock._peekTimer);
   const dockSide=dock.dataset.dockSide||'right',dockTop=dock.getBoundingClientRect().top;
   dock.classList.remove('is-peeking','opens-left','opens-right','is-manually-open','is-details-open');
   dock.style.setProperty('left',dockSide==='left'?'0px':'auto','important');
   dock.style.setProperty('right',dockSide==='right'?'0px':'auto','important');
   dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,dockTop))+'px','important');
   try{await youthSection('announcements')}catch(error){console.warn('Não foi possível abrir os avisos',error)}
  });
  window.addEventListener('resize',()=>{
   if(!dock.isConnected)return;
   const side=dock.dataset.dockSide||'right',r=dock.getBoundingClientRect();
   dock.style.setProperty('left',side==='left'?'0px':'auto','important');
   dock.style.setProperty('right',side==='right'?'0px':'auto','important');
   dock.style.setProperty('top',Math.max(88,Math.min(innerHeight-dock.offsetHeight-88,r.top))+'px','important');
  });
  dock._showAutoPeek=showAutoPeek;
 }
 const active=(announcements||[]).filter(item=>(!['rehearsal','event'].includes(item.communication_type)||!item.event_starts_at||new Date(item.event_starts_at)>new Date())&&(!item.expires_at||new Date(item.expires_at)>new Date()));
 const ackMap=new Map((acknowledgements||[]).map(item=>[item.announcement_id,item]));
 const unread=active.filter(item=>!ackMap.get(item.id)?.viewed_at);
 const urgent=unread.some(item=>item.priority==='urgent');
 const previewItems=unread.length?unread:active;
 if(!Number.isInteger(dock._noticePreviewIndex))dock._noticePreviewIndex=0;
 dock._noticePreviewIndex=previewItems.length?dock._noticePreviewIndex%previewItems.length:0;
 const count=dock.querySelector('.youth-notice-float-count'),preview=dock.querySelector('.youth-notice-float-preview'),heading=dock.querySelector('.youth-notice-float-copy strong');
 const card=dock.querySelector('.youth-notice-float-card'),thumb=dock.querySelector('.youth-notice-float-thumb'),cardTitle=dock.querySelector('.youth-notice-float-card-title'),cardBody=dock.querySelector('.youth-notice-float-card-body');
 const paintPreview=item=>{
  preview.textContent=item?(item.title||'Toque para ver os comunicados'):'Tudo em dia por aqui';
  cardTitle.textContent=item?.title||'Avisos da igreja';
  cardBody.textContent=item?cleanContentText(item.body||'Confira os detalhes deste comunicado.'):'Fique por dentro das novidades';
  if(item?.media_url&&item.media_type==='image'){thumb.src=item.media_url;thumb.hidden=false;card.classList.add('has-image')}else{thumb.removeAttribute('src');thumb.hidden=true;card.classList.remove('has-image')}
 };
 paintPreview(previewItems[dock._noticePreviewIndex]);
 dock._rotateNoticePreview=()=>{
  const items=dock._noticePreviewItems||[];
  if(items.length<2)return;
  dock._noticePreviewIndex=((dock._noticePreviewIndex||0)+1)%items.length;
  paintPreview(items[dock._noticePreviewIndex]);
 };
 dock._noticePreviewItems=previewItems;
 count.hidden=!unread.length;count.textContent=unread.length>99?'99+':String(unread.length);
 heading.textContent=urgent?'Aviso importante':unread.length?unread.length+' aviso(s) novo(s)':'Avisos da igreja';
 dock.dataset.hasActive=active.length?'1':'0';
 dock.classList.toggle('has-unread',unread.length>0);dock.classList.toggle('is-urgent',urgent);
 dock.setAttribute('aria-label',unread.length?'Abrir avisos. '+unread.length+' não lidos. Arraste para mover.':'Abrir avisos. Arraste para mover.');
 if(animate&&active.length)dock._showAutoPeek?.(8500);
 if(!dock._idlePeekTimer){dock._idlePeekTimer=window.setInterval(()=>{
  if(!dock.isConnected||dock.dataset.hasActive!=='1'||document.hidden||document.getElementById('youth-announcements')&&!document.getElementById('youth-announcements').hidden||dock.classList.contains('is-dragging')||dock.classList.contains('is-manually-open'))return;
  dock._rotateNoticePreview?.();
  dock._showAutoPeek?.(8500);
 },30000)}

}
function showYouthNoticeToast(notice){
 const old=document.getElementById('youth-live-notice-toast');if(old)old.remove();
 const toast=el('section','youth-live-notice-toast'+(notice.priority==='urgent'?' is-urgent':notice.priority==='important'?' is-important':''));toast.id='youth-live-notice-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');
 const icon=el('span','youth-live-notice-icon',notice.priority==='urgent'?'⚠':notice.priority==='important'?'✦':'🔔');
 const copy=el('span','youth-live-notice-copy');copy.append(el('strong','',notice.priority==='urgent'?'AVISO URGENTE':'CHEGOU NOVIDADE'),el('small','',notice.title||'Há um novo comunicado da juventude.'));
 const open=btn('VER AGORA →',async()=>{toast.remove();try{await youthSection('announcements');openAnnouncementDetails(notice)}catch(e){alert(e.message)}},'youth-live-notice-open');
 const close=btn('×',()=>toast.remove(),'youth-live-notice-close');close.setAttribute('aria-label','Fechar alerta');
 toast.append(icon,copy,open,close);document.body.append(toast);
 window.clearTimeout(toast._dismissTimer);toast._dismissTimer=window.setTimeout(()=>{if(toast.isConnected)toast.classList.add('is-settling')},14000);
}
async function pollYouthAnnouncements(){
 if(!state.youthToken||!state.youth)return;
 try{
  const data=await youthCall('announcements');
  const fresh=(data.announcements||[]).filter(item=>!youthKnownNoticeIds.has(item.id));
  renderYouthNoticeFloat(data.announcements||[],data.acknowledgements||[],fresh.length>0);
  (data.announcements||[]).forEach(item=>youthKnownNoticeIds.add(item.id));
  if(fresh.length){
   fresh.sort((a,b)=>({urgent:0,important:1,normal:2}[a.priority]??2)-({urgent:0,important:1,normal:2}[b.priority]??2)||new Date(b.created_at||0)-new Date(a.created_at||0));
   showYouthNoticeToast(fresh[0]);
   if($('youth-home')&&!$('youth-home').hidden)await youthSection('home');
   const hub=document.querySelector('#youth-home-announcements .youth-notice-hub');
   if(hub){const count=Number(hub.dataset.unread||0)+fresh.length;hub.dataset.unread=String(count);const badge=hub.querySelector('.youth-notice-hub-count');if(badge)badge.textContent=count+' NOVO'+(count===1?'':'S');}
  }
 }catch(error){console.warn('Não foi possível verificar novos avisos',error)}
}
function startYouthNoticeMonitor(){
 if(youthNoticeMonitorTimer)window.clearInterval(youthNoticeMonitorTimer);
 youthNoticeMonitorTimer=window.setInterval(()=>{if(!document.hidden)pollYouthAnnouncements()},45000);
}
async function showYouth(){
 $('admin-floating-nav').hidden=true;$('admin-fab-menu').hidden=true;$('admin-back-overview').setAttribute('aria-expanded','false');$('admin-back-overview').classList.remove('is-open');
 $('login-view').hidden=true;$('dashboard-view').hidden=true;$('youth-view').hidden=false;$('youth-name').textContent=state.youth.display_name;$('youth-logout').textContent=state.adminParticipantMode?'Voltar à administração':'Sair';
 // Cria o atalho imediatamente, antes de qualquer chamada de rede ou renderização da página inicial.
 renderYouthNoticeFloat([],[]);
 const d=await youthCall('profile');state.youthProfile=d.profile;await syncYouthPushState();await youthSection('home');try{const initialNotices=await youthCall('announcements');renderYouthNoticeFloat(initialNotices.announcements||[],initialNotices.acknowledgements||[],true)}catch(error){console.warn('Não foi possível carregar o atalho de avisos',error)}startYouthNoticeMonitor();
 const reminderId=new URLSearchParams(location.search).get('announcement_reminder');if(reminderId){history.replaceState(null,'',location.pathname);try{const announcementData=await youthCall('announcements'),reminder=(announcementData.announcements||[]).find(x=>x.id===reminderId);if(reminder){const ack=(announcementData.acknowledgements||[]).find(x=>x.announcement_id===reminder.id);if(ack){reminder.viewed_at=ack.viewed_at;reminder.acknowledged_at=ack.acknowledged_at;reminder.attendance_response=ack.attendance_response||null}await youthSection('announcements');openAnnouncementDetails(reminder)}}catch(e){console.warn('Não foi possível abrir o aviso do lembrete',e)}}
 const announcementId=new URLSearchParams(location.search).get('announcement');if(announcementId){history.replaceState(null,'',location.pathname);try{const announcementData=await youthCall('announcements'),announcement=(announcementData.announcements||[]).find(x=>x.id===announcementId);if(announcement){const ack=(announcementData.acknowledgements||[]).find(x=>x.announcement_id===announcement.id);if(ack){announcement.viewed_at=ack.viewed_at;announcement.acknowledged_at=ack.acknowledged_at;announcement.attendance_response=ack.attendance_response||null}await youthSection('announcements');openAnnouncementDetails(announcement)}}catch(e){console.warn('Não foi possível abrir o aviso da notificação',e)}}
 const dailyId=new URLSearchParams(location.search).get('daily_content');
 if(dailyId){try{const [studies,words]=await Promise.all([youthCall('study'),youthCall('word')]);const study=(studies.contents||[]).find(x=>x.id===dailyId),word=(words.contents||[]).find(x=>x.id===dailyId),chosen=study||word;if(chosen){history.replaceState(null,'',location.pathname);await openSpiritualReader(chosen,study?'study':'word')}}catch(e){console.warn('Não foi possível abrir o Conteúdo do Dia',e)}}
 const communityPostId=new URLSearchParams(location.search).get('community_post');if(communityPostId){history.replaceState(null,'',location.pathname);try{await youthSection('community');requestAnimationFrame(()=>{const target=$('community-post-'+communityPostId);if(target){target.scrollIntoView({behavior:'smooth',block:'center'});target.classList.add('community-post-highlight')}})}catch(e){console.warn('Não foi possível abrir a publicação compartilhada',e)}}
}

function youtubeEmbedUrl(raw){
 try{const u=parseAppUrl(raw);let id='';if(u.hostname==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';else if(/(^|\.)youtube\.com$/.test(u.hostname)){if(u.pathname==='/watch')id=new URLSearchParams(u.search).get('v')||'';else if(/^\/(embed|shorts|live)\//.test(u.pathname))id=u.pathname.split('/')[2]||''}return /^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube-nocookie.com/embed/'+id:null}catch{return null}
}
async function startContentActivity(contentId){return await youthCall('start_content',{content_id:contentId})}
async function prepareReadingCompletion(content,card,canComplete=()=>true){
 const status=el('p','activity-status','');let refreshFinish=()=>{};
 const start=btn('Começar leitura',async()=>{
  start.disabled=true;start.textContent='Iniciando…';
  try{
   const d=await startContentActivity(content.id);
   if(d.completed){status.textContent='Atividade já concluída. Seus pontos foram registrados anteriormente.';start.textContent='Concluído';return}
   let elapsedReady=!(d.minimum_seconds>0),finish;
   const refresh=()=>{
    if(!finish||finish.dataset.saving==='true')return;
    const reached=canComplete(),ready=elapsedReady&&reached;
    finish.disabled=!ready;
    status.textContent=!elapsedReady?'Leia com atenção. O tempo mínimo ainda não foi atingido.':!reached?'Continue a leitura até perto do final para liberar a conclusão.':'Você chegou ao final. Se terminou, confirme sua leitura.';
   };
   refreshFinish=refresh;
   finish=btn('Concluir leitura',async()=>{
    if(finish.disabled)return;
    finish.disabled=true;finish.dataset.saving='true';finish.textContent='Registrando…';
    try{const result=await youthCall('complete_content',{content_id:content.id});status.textContent=result.already_counted?'Esta atividade já tinha sido pontuada.':'Leitura concluída! '+(result.awarded||0)+' pontos adicionados.';finish.textContent='Concluído'}
    catch(e){finish.dataset.saving='false';status.textContent=e.message;finish.textContent='Concluir leitura';refresh()}
   },'primary small-button');
   card.append(finish);start.textContent='Leitura iniciada';refresh();
   if(d.minimum_seconds>0)setTimeout(()=>{elapsedReady=true;refresh()},d.minimum_seconds*1000);
  }catch(e){status.textContent=e.message;start.disabled=false;start.textContent='Começar leitura'}
 },'secondary small-button');
 card.append(start,status);
 return ()=>refreshFinish();
}
let youtubeApiPromise=null;
function loadYouTubeApi(){
 if(window.YT?.Player)return Promise.resolve();
 if(!youtubeApiPromise)youtubeApiPromise=new Promise(resolve=>{
  const previous=window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady=()=>{if(typeof previous==='function')previous();resolve()};
  if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';document.head.append(script)}
 });
 return youtubeApiPromise;
}
async function attachVideoProgress(frame,content,card){
 const status=el('p','activity-status','Acompanhe o vídeo até o final para registrar a conclusão.');card.append(status);
 try{
  await loadYouTubeApi();let started=false,completed=false,startPromise=null;
  new window.YT.Player(frame,{events:{onStateChange:async event=>{
   if(event.data===1&&!started){started=true;startPromise=startContentActivity(content.id);try{await startPromise;status.textContent='Vídeo em reprodução. A conclusão será registrada ao terminar.'}catch(e){status.textContent=e.message}}
   if(event.data===0&&!completed&&started){completed=true;try{await startPromise;const result=await youthCall('complete_content',{content_id:content.id,player_ended:true});status.textContent=result.already_counted?'Vídeo já concluído anteriormente.':'Vídeo concluído! '+(result.awarded||0)+' pontos adicionados.'}catch(e){status.textContent=e.message}}
  }}});
 }catch(e){status.textContent='Não foi possível acompanhar a reprodução deste vídeo neste dispositivo.'}
}

async function shareSoifortesApp(){
 const url=location.origin+location.pathname;
 const title='IPR Soifortes';
 const text='Vem fazer parte da juventude IPR Soifortes! 💜\nAcompanhe avisos, encontros, estudos e devocionais pelo nosso aplicativo.';
 try{
  if(navigator.share){await navigator.share({title,text,url});return}
  const message=text+'\n\nAcesse o app: '+url;
  window.open('https://wa.me/?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
 }catch(error){if(error?.name!=='AbortError')alert('Não foi possível compartilhar o app: '+(error.message||'tente novamente.'))}
}
async function getParticipantCode(participantId,hasActiveCode){
 let result;
 if(hasActiveCode){
  result=await db.functions.invoke('manage-participants',{body:{participant_id:participantId,action:'view'}});
  if(result.error)throw result.error;
  if(result.data?.needs_reset){
   if(!confirm('O código anterior não pode ser recuperado. Gerar um novo código? O código antigo deixará de funcionar.'))return null;
   result=await db.functions.invoke('manage-participants',{body:{participant_id:participantId}});
  }
 }else result=await db.functions.invoke('manage-participants',{body:{participant_id:participantId}});
 if(result.error)throw result.error;
 if(!result.data?.success||!result.data?.code)throw new Error(result.data?.error||'Não foi possível obter o código de acesso.');
 return result.data.code;
}
async function shareParticipantInvite(participant,hasActiveCode){
 const code=await getParticipantCode(participant.id,hasActiveCode);
 if(!code)return;
 const url=location.origin+location.pathname;
 const name=participant.display_name||'';
 const title='Seu acesso ao IPR Soifortes';
 const text='Olá'+(name?' '+name:'')+'! 💜\n\nSeu acesso ao aplicativo da juventude IPR Soifortes está pronto.\n\n🔐 Seu código individual: '+code+'\n\n📲 Entre por aqui: '+url+'\n\nNa tela inicial, escolha o acesso dos jovens e digite seu código de 4 números. Não compartilhe esse código com outras pessoas.';
 try{
  if(navigator.share){await navigator.share({title,text,url});return}
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');
 }catch(error){if(error?.name!=='AbortError')alert('Não foi possível compartilhar o convite: '+(error.message||'tente novamente.'))}
}
async function shareAnnouncementWhatsApp(a){
 const lines=['*'+(a.title||'Convite da IPR SOIFORTES')+'*'];
 if(a.event_starts_at){const date=new Date(a.event_starts_at);if(!Number.isNaN(date.getTime())){lines.push('📅 '+new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(date));lines.push('🕒 '+new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(date));}}
 if(a.event_location)lines.push('📍 '+a.event_location);
 if(a.body)lines.push('',String(a.body).trim());
 lines.push('','Será muito bom ter você com a gente! ❤️','IPR SOIFORTES • JUVENTUDE');
 const text=lines.join('\n');
 if(a.media_url&&a.media_type!=='video'&&navigator.share){
  try{
   const response=await fetch(a.media_url);
   if(!response.ok)throw new Error('Não foi possível obter a imagem.');
   const blob=await response.blob();
   const mime=blob.type||'image/jpeg',extension=(mime.split('/')[1]||'jpeg').split(';')[0];
   const file=new File([blob],'convite-ipr-soifortes.'+extension,{type:mime});
   if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({title:a.title||'Convite IPR SOIFORTES',text,files:[file]});return;}
  }catch(error){console.warn('Compartilhamento da imagem indisponível neste navegador:',error);}
 }
 if(navigator.share){try{await navigator.share({title:a.title||'Convite IPR SOIFORTES',text});return;}catch(error){if(error.name==='AbortError')return;}}
 window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');
}
async function shareAnnouncement(a){
 const url=location.origin+location.pathname,text=[a.title,a.body].filter(Boolean).join('\n\n');
 try{if(navigator.share){await navigator.share({title:a.title||'Comunicação IPR SOIFORTES',text,url});return}
 const value=[text,url].filter(Boolean).join('\n\n');
 if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);alert('Texto e link copiados. Agora é só enviar para seus contatos.');return}
 const area=el('textarea');area.value=value;document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();alert(ok?'Texto e link copiados.':'Não foi possível copiar automaticamente.');
 }catch(e){if(e?.name!=='AbortError')alert('Não foi possível compartilhar: '+(e.message||'tente novamente.'))}
}
function openNextEventDetails(event){
 const old=document.getElementById('next-event-detail-dialog');if(old)old.remove();
 const dialog=document.createElement('dialog');dialog.id='next-event-detail-dialog';dialog.className='app-dialog announcement-detail-dialog';
 const content=el('div','announcement-detail-content');
 const close=btn('Fechar',()=>dialog.close(),'secondary');
 if(event.media_url){const media=event.media_type==='video'?el('video','announcement-detail-media'):el('img','announcement-detail-media');media.src=event.media_url;if(event.media_type==='video'){media.controls=true;media.playsInline=true}else media.alt=event.title||'Próximo encontro';content.append(media)}
 content.append(el('span','next-event-kicker','NOSSO PRÓXIMO ENCONTRO'),el('h2','',event.title||'Encontro da juventude'));
 const date=new Date(event.starts_at);
 if(!Number.isNaN(date.getTime()))content.append(el('p','announcement-detail-meta',date.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})+' · '+date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})));
 if(event.location)content.append(el('p','announcement-detail-meta','Local: '+event.location));
 if(event.description)content.append(el('p','announcement-detail-body',event.description));
 const actions=el('div','next-event-detail-actions');
 if(event.announcement_id){const openNotice=btn('Ver comunicado completo',async()=>{try{const result=await youthCall('announcements');const notice=(result.announcements||[]).find(x=>x.id===event.announcement_id);if(!notice)throw new Error('O comunicado completo não está disponível.');dialog.close();openAnnouncementDetails(notice)}catch(e){alert(e.message)}},'primary small-button');actions.append(openNotice)}
 actions.append(close);content.append(actions);dialog.append(content);document.body.append(dialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.showModal();
}
function openAnnouncementDetails(a,statusNode){
 const old=document.getElementById('announcement-detail-dialog');if(old)old.remove();
 const isEvent=['event','rehearsal','study'].includes(a.communication_type)&&!!a.event_starts_at;
 const dialog=document.createElement('dialog');dialog.id='announcement-detail-dialog';dialog.className='app-dialog announcement-detail-dialog'+(isEvent?' is-invite':'');
 const content=el('div','announcement-detail-content'+(isEvent?' invite-detail-content':''));
 const close=btn('Fechar',()=>dialog.close(),'secondary');
 if(isEvent){
  const invite=el('article','invite-digital-card');
  const ribbon=el('div','invite-card-ribbon','CONVITE DA JUVENTUDE');
  const hero=el('div','invite-card-hero');
  if(a.media_url){
   const media=a.media_type==='video'?el('video','invite-card-background'):el('img','invite-card-background');
   media.src=a.media_url;
   if(a.media_type==='video'){media.controls=true;media.playsInline=true}else{media.alt='';media.setAttribute('aria-hidden','true')}
   hero.append(media);
  }
  const shade=el('div','invite-card-shade');
  const details=el('div','invite-card-details invite-card-overlay-details');
  const brand=el('div','invite-card-overlay-brand','IPR SOIFORTES');
  const eyebrow=el('span','invite-card-eyebrow','VOCÊ É NOSSO CONVIDADO');
  const title=el('h2','invite-card-title',a.title||'Encontro da juventude');
  details.append(brand,eyebrow,title);
  const date=new Date(a.event_starts_at);
  const dateText=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(date);
  const timeText=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(date);
  const info=el('div','invite-card-info-grid');
  const dateInfo=el('div','invite-card-info'),dateIcon=el('span','invite-card-info-icon','📅'),dateCopy=el('div');
  dateCopy.append(el('small','','DATA'),el('strong','',dateText));dateInfo.append(dateIcon,dateCopy);
  const timeInfo=el('div','invite-card-info'),timeIcon=el('span','invite-card-info-icon','🕒'),timeCopy=el('div');
  timeCopy.append(el('small','','HORÁRIO'),el('strong','',timeText));timeInfo.append(timeIcon,timeCopy);
  info.append(dateInfo,timeInfo);
  if(a.event_location){const place=el('div','invite-card-info invite-card-location'),placeIcon=el('span','invite-card-info-icon','📍'),placeCopy=el('div');placeCopy.append(el('small','','LOCAL'),el('strong','',a.event_location));place.append(placeIcon,placeCopy);info.append(place)}
  details.append(info);
  if(a.body)details.append(el('p','invite-card-message',a.body));
  const footer=el('div','invite-card-footer','IPR SOIFORTES • JUVENTUDE');
  details.append(footer);
  hero.append(shade,details);
  invite.append(ribbon,hero);
  content.append(invite);
 }else{
  if(a.media_url){const media=a.media_type==='video'?el('video','announcement-detail-media'):el('img','announcement-detail-media');media.src=a.media_url;if(a.media_type==='video'){media.controls=true;media.playsInline=true}else media.alt=a.title||'Imagem da comunicação';content.append(media)}
  content.append(el('h2','',a.title||'Comunicação'));
  if(a.body)content.append(el('p','announcement-detail-body',a.body));
 }
 if(isEvent){
  const confirmation=el('section','announcement-confirmation invite-confirmation');
  confirmation.append(el('strong','','Você vai participar?'));
  const copy=el('p','announcement-confirmation-copy',a.attendance_response==='going'?'🙋 Sua presença está confirmada!':a.attendance_response==='not_going'?'Você informou que não poderá participar.':'Responda para avisar a equipe que você vai.');
  const choices=el('div','announcement-rsvp-choices');
  const going=btn('🙋 Eu vou',()=>saveResponse('going'),'primary small-button'),notGoing=btn('🙅 Não vou',()=>saveResponse('not_going'),'secondary small-button');
  const clear=btn('Alterar minha resposta',()=>saveResponse('clear'),'secondary small-button');
  const paint=()=>{going.classList.toggle('is-selected',a.attendance_response==='going');notGoing.classList.toggle('is-selected',a.attendance_response==='not_going');clear.hidden=!a.attendance_response};
  async function saveResponse(response){
   going.disabled=true;notGoing.disabled=true;clear.disabled=true;
   try{
    const result=await youthCall('respond_announcement',{announcement_id:a.id,response:response==='clear'?null:response});
    a.attendance_response=result.response||null;a.acknowledged_at=result.response?new Date().toISOString():null;
    copy.textContent=a.attendance_response==='going'?'🙋 Presença confirmada!':a.attendance_response==='not_going'?'🙅 Você informou que não poderá participar.':'Sua resposta foi removida. Você pode escolher novamente.';
    if(statusNode){statusNode.textContent=a.attendance_response==='going'?'🙋 Você confirmou que vai':a.attendance_response==='not_going'?'🙅 Você avisou que não vai':'⏳ Ainda não respondeu';statusNode.classList.toggle('is-acknowledged',!!a.attendance_response);statusNode.classList.toggle('is-not-going',a.attendance_response==='not_going')}
    paint();
   }catch(e){copy.textContent='Não foi possível registrar: '+e.message}
   finally{going.disabled=false;notGoing.disabled=false;clear.disabled=false}
  }
  choices.append(going,notGoing);confirmation.append(copy,choices,clear);content.append(confirmation);paint();
 }else{
  const confirmation=el('section','announcement-confirmation');
  confirmation.append(el('strong','','Confirmação de leitura'));
  const actionLabel='Estou ciente',completedLabel='✓ Você confirmou que está ciente';
  confirmation.append(el('p','announcement-confirmation-copy',a.acknowledged_at?'Você já confirmou que está ciente deste comunicado.':'Ao tocar abaixo, você confirma que leu e está ciente deste comunicado.'));
  const acknowledge=btn(a.acknowledged_at?completedLabel:actionLabel,async()=>{
   acknowledge.disabled=true;acknowledge.textContent='Registrando…';
   try{await youthCall('acknowledge_announcement',{announcement_id:a.id});a.acknowledged_at=new Date().toISOString();acknowledge.textContent=completedLabel;confirmation.querySelector('.announcement-confirmation-copy').textContent='Sua confirmação foi registrada.';if(statusNode){statusNode.textContent='✓ Você confirmou';statusNode.classList.add('is-acknowledged')}}catch(e){acknowledge.disabled=false;acknowledge.textContent=actionLabel;confirmation.querySelector('.announcement-confirmation-copy').textContent=e.message}
  },'primary small-button');
  if(a.acknowledged_at)acknowledge.disabled=true;confirmation.append(acknowledge);content.append(confirmation);
 }
 const whatsappInvite=btn('✆ Convidar pelo WhatsApp',()=>shareAnnouncementWhatsApp(a),'whatsapp-share-button');content.append(whatsappInvite);content.append(close);dialog.append(content);document.body.append(dialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.showModal();
 youthCall('view_announcement',{announcement_id:a.id}).then(()=>{if(!a.acknowledged_at&&statusNode&&!isEvent)statusNode.textContent='Visualizado'}).catch(e=>console.warn('Não foi possível registrar a visualização do comunicado:',e));
}

async function openSpiritualReader(content,sectionName){
 const old=$('spiritual-reader-dialog');if(old)old.remove();
 const safeContent={...content,summary:cleanContentText(content.summary),body:cleanContentText(content.body)};content=safeContent;
 const typeLabels={word:'DEVOCIONAL',study:'ESTUDO BÍBLICO',verses:'VERSÍCULO E REFLEXÃO'};
 const typeLabel=typeLabels[sectionName]||'LEITURA';
 const fullText=[content.title,content.summary,content.body].filter(Boolean).join('\n\n');
 const words=fullText.trim()?fullText.trim().split(/\s+/).length:0;
 const minutes=Math.max(1,Math.ceil(words/220));
 const libraryData=await youthCall('reading_library').catch(()=>({items:[]}));
 let localSaved={};try{localSaved=JSON.parse(localStorage.getItem('ipr-reading-'+content.id)||'{}')||{}}catch{}
 const saved=(libraryData.items||[]).find(x=>x.content_id===content.id)||localSaved;
 let favorite=!!saved.is_favorite,readLater=!!saved.read_later,theme=saved.reading_theme||'light';
 let fontSize=Number(saved.font_size)||18,lineSpacing=Number(saved.line_spacing)||1.95;
 const dialog=el('dialog','spiritual-reader-dialog');dialog.id='spiritual-reader-dialog';
 const shell=el('div','spiritual-reader-shell');
 const top=el('header','spiritual-reader-top');
 const back=btn('← Voltar',()=>dialog.close(),'secondary small-button');
 const type=el('span','spiritual-reader-type',typeLabel);
 const readerActions=el('div','spiritual-reader-actions');
 const favoriteButton=btn(favorite?'♥ Favorito':'♡ Favoritar',()=>{favorite=!favorite;favoriteButton.textContent=favorite?'♥ Favorito':'♡ Favoritar';favoriteButton.classList.toggle('is-active',favorite);saveState({is_favorite:favorite}).catch(e=>{reflectionStatus.textContent=e.message})},'secondary small-button');
 const laterButton=btn(readLater?'✓ Ler depois':'＋ Ler depois',()=>{readLater=!readLater;laterButton.textContent=readLater?'✓ Na lista de leitura':'＋ Ler depois';laterButton.classList.toggle('is-active',readLater);saveState({read_later:readLater}).catch(e=>{reflectionStatus.textContent=e.message})},'secondary small-button');
 if(favorite)favoriteButton.classList.add('is-active');if(readLater)laterButton.classList.add('is-active');
 const optionsDetails=el('details','spiritual-reader-options');
 const optionsSummary=el('summary','',favorite||readLater?'♡ Salvos e organização':'♡ Opções');
 optionsDetails.append(optionsSummary,favoriteButton,laterButton);
 readerActions.append(optionsDetails);top.append(back,type,readerActions);
 const hero=el('section','spiritual-reader-hero');
 hero.append(el('span','spiritual-reader-kicker','UM TEMPO PARA CRESCER'),el('h2','',content.title||'Leitura'),el('p','spiritual-reader-meta',minutes+' min de leitura'));
 if(content.verse_reference)hero.append(el('p','spiritual-reader-reference',content.verse_reference));
 const tools=el('div','spiritual-reader-tools');
 const progressLabel=el('span','spiritual-reader-progress-label','Sua leitura · '+(saved.progress_percent||0)+'%');
 const progressTrack=el('div','spiritual-reader-progress-track'),progressBar=el('span','spiritual-reader-progress-bar');progressBar.style.width=(saved.progress_percent||0)+'%';progressTrack.append(progressBar);
 const fontTools=el('div','spiritual-reader-font-tools');
 const body=el('div','spiritual-reader-body',content.body||(!content.summary?'Este conteúdo não possui texto completo cadastrado.':''));
 body.style.fontSize=fontSize+'px';body.style.lineHeight=String(lineSpacing);
 const smaller=btn('A−',()=>{fontSize=Math.max(15,fontSize-1);body.style.fontSize=fontSize+'px';saveState({font_size:fontSize})},'secondary small-button');
 const larger=btn('A+',()=>{fontSize=Math.min(24,fontSize+1);body.style.fontSize=fontSize+'px';saveState({font_size:fontSize})},'secondary small-button');
 const spacing=btn('↕ Espaçamento',()=>{lineSpacing=lineSpacing>=2.2?1.65:Math.round((lineSpacing+.15)*100)/100;body.style.lineHeight=String(lineSpacing);saveState({line_spacing:lineSpacing})},'secondary small-button');
 const themeMenu=el('details','spiritual-reader-theme-menu');
 const themeSummary=el('summary','','Tema: '+({light:'Claro',sepia:'Sépia',dark:'Escuro'}[theme]||'Claro'));
 const themeButtons=el('div','spiritual-reader-theme-list');
 const setTheme=value=>{theme=value;dialog.dataset.readingTheme=value;themeSummary.textContent='Tema: '+({light:'Claro',sepia:'Sépia',dark:'Escuro'}[value]||'Claro');themeButtons.querySelectorAll('button').forEach(b=>{b.classList.toggle('is-active',b.dataset.theme===value);b.setAttribute('aria-pressed',String(b.dataset.theme===value))});saveState({reading_theme:value})};
 [['light','Claro'],['sepia','Sépia'],['dark','Escuro']].forEach(([value,label])=>{const b=btn(label,()=>{setTheme(value);themeMenu.open=false},'secondary small-button');b.dataset.theme=value;b.setAttribute('aria-pressed',String(value===theme));themeButtons.append(b)});
 themeMenu.append(themeSummary,themeButtons);
 fontTools.append(el('span','','Tamanho e espaçamento'),smaller,larger,spacing,themeMenu);
 const toolsRow=el('details','spiritual-reader-settings-float');
 const settingsSummary=el('summary','','Aa Ajustes');
 const settingsPanel=el('div','spiritual-reader-settings-panel');
 settingsPanel.append(fontTools);
 toolsRow.append(settingsSummary,settingsPanel);
 tools.append(progressLabel,progressTrack);
 const reading=el('main','spiritual-reader-content');
 if(content.summary)reading.append(el('p','spiritual-reader-summary',content.summary));
 reading.append(body);
 if(content.external_url){const source=el('a','content-source-link spiritual-reader-source','Consultar fonte original');source.href=content.external_url;source.target='_blank';source.rel='noopener noreferrer';reading.append(source)}
 const footer=el('footer','spiritual-reader-footer');
 const reflectionPanel=el('section','spiritual-reader-reflection');
 reflectionPanel.append(el('h3','','Minha reflexão'));
 reflectionPanel.append(el('p','','O que aprendi? Como posso colocar isso em prática?'));
 const reflection=el('textarea','spiritual-reader-reflection-input');reflection.maxLength=5000;reflection.rows=4;reflection.placeholder='Escreva aqui o que ficou no seu coração…';reflection.value=saved.reflection||'';
 const reflectionStatus=el('small','spiritual-reader-reflection-status','Sua reflexão fica salva na sua conta.');
 const saveReflection=btn('Salvar reflexão',async()=>{saveReflection.disabled=true;try{await saveState({reflection:reflection.value});reflectionStatus.textContent='Reflexão salva.'}catch(e){reflectionStatus.textContent=e.message}finally{saveReflection.disabled=false}},'primary small-button');
 reflectionPanel.append(reflection,saveReflection,reflectionStatus);
 const audioRow=el('div','spiritual-reader-audio-row');
 const audioStatus=el('small','','');
 const audioButton=btn('▶ Ouvir estudo',()=>{if(!('speechSynthesis'in window)){audioStatus.textContent='Leitura em voz alta não disponível neste navegador.';return}if(window.speechSynthesis.speaking){window.speechSynthesis.cancel();audioButton.textContent='▶ Ouvir estudo';audioStatus.textContent='Áudio pausado.';return}const utterance=new SpeechSynthesisUtterance(fullText);utterance.lang='pt-BR';utterance.rate=0.95;utterance.onend=()=>{audioButton.textContent='▶ Ouvir estudo'};utterance.onerror=()=>{audioButton.textContent='▶ Ouvir estudo';audioStatus.textContent='Não foi possível reproduzir o áudio.'};window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);audioButton.textContent='Ⅱ Pausar áudio';audioStatus.textContent='Leitura em voz alta.'},'secondary small-button');
 audioRow.append(audioButton,audioStatus);
 const activity=el('div','spiritual-reader-activity');
 footer.append(reflectionPanel,audioRow,el('p','','Leia com calma. Separe um momento para refletir sobre o que Deus está ensinando.'),activity);
 shell.append(top,hero,tools,reading,footer,toolsRow);dialog.append(shell);document.body.append(dialog);
 dialog.dataset.readingTheme=theme;themeButtons.querySelectorAll('button').forEach(b=>{b.classList.toggle('is-active',b.dataset.theme===theme);b.setAttribute('aria-pressed',String(b.dataset.theme===theme))});
 let lastProgress=Number(saved.progress_percent)||0,refreshCompletion=()=>{},saveTimer=null;
 async function saveState(patch={}){
  const payload={content_id:content.id,is_favorite:favorite,read_later:readLater,reflection:reflection.value,progress_percent:lastProgress,scroll_top:Math.round(dialog.scrollTop||0),font_size:fontSize,reading_theme:theme,line_spacing:lineSpacing,...patch};
  try{localStorage.setItem('ipr-reading-'+content.id,JSON.stringify(payload))}catch{}
  return youthCall('save_reading_state',payload);
 }
 const updateProgress=()=>{const max=dialog.scrollHeight-dialog.clientHeight;lastProgress=max>0?Math.min(100,Math.round(dialog.scrollTop/max*100)):100;progressBar.style.width=lastProgress+'%';progressLabel.textContent='Sua leitura · '+lastProgress+'%';refreshCompletion();if(saveTimer)clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveState().catch(()=>{}),1800)};
 dialog.addEventListener('scroll',updateProgress,{passive:true});
 dialog.addEventListener('close',()=>{if(window.speechSynthesis)window.speechSynthesis.cancel();saveState().catch(e=>console.warn('Não foi possível salvar a posição de leitura',e));dialog.remove()},{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 if(sectionName!=='videos')refreshCompletion=prepareReadingCompletion(content,activity,()=>lastProgress>=85);
 dialog.showModal();
 setTimeout(()=>{if(saved.scroll_top)dialog.scrollTop=saved.scroll_top;updateProgress()},80);
}

function renderDevotionalDice(host){
 if(host.querySelector('.devotional-dice'))return;
 const options=[
  {name:'Orar',icon:'🙏',minutes:10,desc:'Converse com Deus com sinceridade. Agradeça, apresente suas preocupações e aproveite esse tempo com Ele.',ref:'Filipenses 4:6-7'},
  {name:'Refletir',icon:'📖',minutes:5,desc:'Leia uma passagem bíblica com calma e pense no que ela revela sobre Deus e sobre sua caminhada.',ref:'Salmo 119:105'},
  {name:'Louvar',icon:'🎵',minutes:10,desc:'Escolha um louvor e dedique esse momento a adorar a Deus. Você também pode cantar.',ref:'Salmo 100:1-2'},
  {name:'Silêncio',icon:'🤫',minutes:5,desc:'Afaste as distrações, respire com tranquilidade e permaneça alguns instantes em quietude diante de Deus.',ref:'Salmo 46:10'},
  {name:'Gratidão',icon:'❤️',minutes:5,desc:'Lembre-se de motivos pelos quais você é grato. Agradeça a Deus por cada um deles.',ref:'1 Tessalonicenses 5:18'},
  {name:'Escrever',icon:'✍️',minutes:10,desc:'Registre uma oração, um pensamento ou algo que tocou seu coração durante seu momento com Deus.',ref:'Habacuque 2:2'}
 ];
 const section=el('section','panel devotional-dice'),intro=el('div','devotional-dice-intro');
 intro.append(el('span','eyebrow','UM MOMENTO COM DEUS'),el('h2','','Dado com Deus'),el('p','muted','Deixe o dado sortear uma experiência para o seu momento devocional. Chacoalhe o celular ou toque no botão.'));
 const play=el('div','devotional-dice-play'),cube=el('div','devotional-dice-cube','🎲');
 const shake=btn('〰 Ativar chacoalhar',enableShake,'secondary small-button');shake.classList.add('devotional-shake-button');
 const roll=btn('Jogar o dado',rollDice,'primary devotional-roll-button');play.append(cube,roll,shake);
 const status=el('p','devotional-dice-status','Seu próximo momento pode começar com uma simples pausa.');
 const result=el('div','devotional-dice-result');result.hidden=true;section.append(intro,play,status,result);host.prepend(section);
 let lastIndex=-1,interval=null,remaining=0,shakeOn=false,lastShake=0,accel=0;
 function stopTimer(){if(interval)clearInterval(interval);interval=null}
 function timerText(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
 function startTimer(){const display=result.querySelector('.devotional-timer-value'),start=result.querySelector('[data-timer-start]');if(!display||!start)return;if(interval){stopTimer();start.textContent='Continuar';return}if(remaining<=0)remaining=options[lastIndex].minutes*60;start.textContent='Pausar';interval=setInterval(()=>{remaining=Math.max(0,remaining-1);display.textContent=timerText(remaining);if(remaining===0){stopTimer();start.textContent='Começar novamente';const note=result.querySelector('.devotional-timer-note');if(note)note.textContent='Seu tempo terminou. Que esse momento continue dando frutos no seu dia.';if(navigator.vibrate)navigator.vibrate([120,70,180])}},1000)}
 function showResult(index){stopTimer();lastIndex=index;const item=options[index];remaining=item.minutes*60;result.replaceChildren();result.hidden=false;const top=el('div','devotional-result-heading');top.append(el('span','devotional-result-icon',item.icon),el('div','',item.name),el('span','devotional-result-time',item.minutes+' min'));result.append(top,el('p','devotional-result-description',item.desc),el('p','devotional-result-reference','Leia também: '+item.ref));if(item.name==='Escrever'){const area=el('textarea','devotional-writing-area');area.rows=3;area.maxLength=2000;area.placeholder='Escreva aqui seu registro pessoal…';result.append(area,el('small','devotional-private-note','Este registro fica somente nesta tela e não é enviado nem salvo no aplicativo.'))}const timer=el('div','devotional-timer');timer.append(el('span','devotional-timer-value',timerText(remaining)),el('small','devotional-timer-note','Tempo sugerido · você pode pausar ou encerrar quando quiser.'));const actions=el('div','devotional-timer-actions'),start=btn('Começar',startTimer,'primary small-button');start.dataset.timerStart='true';const finish=btn('Concluir momento',()=>{stopTimer();result.hidden=true;status.textContent='Momento concluído. Que Deus fortaleça sua caminhada!';if(navigator.vibrate)navigator.vibrate(80)},'secondary small-button');const again=btn('Sortear novamente',rollDice,'secondary small-button');actions.append(start,finish,again);result.append(timer,actions);status.textContent='O dado escolheu: '+item.name+'. Aproveite seu momento!'}
 function rollDice(){if(roll.disabled)return;let index=Math.floor(Math.random()*options.length);if(options.length>1&&index===lastIndex)index=(index+1+Math.floor(Math.random()*(options.length-1)))%options.length;result.hidden=true;roll.disabled=true;cube.classList.remove('is-rolling');void cube.offsetWidth;cube.classList.add('is-rolling');status.textContent='O dado está rolando…';setTimeout(()=>{cube.classList.remove('is-rolling');cube.textContent=options[index].icon;showResult(index);roll.disabled=false;if(navigator.vibrate)navigator.vibrate([45,35,90])},950)}
 async function enableShake(){if(shakeOn){shakeOn=false;window.removeEventListener('devicemotion',onMotion);shake.textContent='〰 Ativar chacoalhar';status.textContent='Chacoalhar desativado. Você ainda pode tocar em Jogar o dado.';return}try{if(!('DeviceMotionEvent'in window))throw new Error('Este aparelho ou navegador não disponibiliza o sensor de movimento.');if(typeof DeviceMotionEvent.requestPermission==='function'){const permission=await DeviceMotionEvent.requestPermission();if(permission!=='granted')throw new Error('Acesso ao movimento não autorizado.')}shakeOn=true;window.addEventListener('devicemotion',onMotion);shake.textContent='〰 Chacoalhar ativado';status.textContent='Agora chacoalhe o celular para lançar o dado!'}catch(e){status.textContent=e.message+' Use o botão Jogar o dado.'}}
 function onMotion(event){const a=event.accelerationIncludingGravity;if(!a)return;const total=Math.abs(a.x||0)+Math.abs(a.y||0)+Math.abs(a.z||0);if(total>26&&total-accel>13&&Date.now()-lastShake>1400){lastShake=Date.now();rollDice()}accel=total}
}

async function renderYouthCommunity(){
 if(communityChatPollTimer){clearInterval(communityChatPollTimer);communityChatPollTimer=null}
 document.querySelectorAll('.community-tools-fab').forEach(node=>node.remove());
 const box=$('youth-community-content');box.replaceChildren();
 let data;
 try{data=await youthCall('community');updateYouthCommunityBadge(data)}catch(error){
  const failed=el('section','panel community-empty');
  failed.append(el('h3','','A comunidade não carregou'),el('p','muted',error?.message||'Não foi possível buscar as publicações agora.'));
  const retry=btn('Tentar novamente',()=>renderYouthCommunity().catch(e=>console.warn('Falha ao recarregar comunidade',e)),'primary');
  failed.append(retry);box.append(failed);return;
 }
 const heading=el('div','page-section-heading community-page-title');heading.append(el('span','eyebrow','UM ESPAÇO DE COMUNHÃO'),el('h2','','Comunidade'),el('p','community-page-subtitle','Converse com a juventude e acompanhe as partilhas de todos.'));box.append(heading);
 if(data.restricted){box.append(el('section','panel','Peça ajuda a um responsável ou converse com a liderança da igreja.'));return}

 const feed=el('section','community-feed');
 const composer=el('form','panel community-composer');
 composer.append(el('div','community-composer-heading','',''));
 const composerTitle=el('div','community-composer-title');
 composerTitle.append(el('span','community-composer-icon','✦'),el('div','','Chega mais, compartilha com a gente'),el('small','','Vale uma foto da sua leitura, de um encontro ou de um momento simples da semana.'));
 const caption=el('textarea','community-caption');caption.rows=3;caption.maxLength=600;caption.placeholder='Conte o que aconteceu, o que passou pela sua cabeça ou o que você gostaria de dividir…';
 const safetyNote=el('small','community-safety-note','Uma legenda do seu jeito já aproxima a galera. Ao escolher a foto, evite expor dados pessoais ou outras pessoas sem autorização.');
 const file=el('input','community-photo-input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.required=true;
 const fileLabel=el('label','community-photo-label');fileLabel.append(el('span','community-photo-label-icon','＋'),el('span','','Escolher uma foto para acompanhar sua publicação'));fileLabel.append(file);
 const preview=el('img','community-photo-preview');preview.hidden=true;preview.alt='Prévia da foto escolhida';
 file.addEventListener('change',()=>{const selected=file.files?.[0];if(!selected){preview.hidden=true;preview.removeAttribute('src');return}if(!['image/jpeg','image/png','image/webp'].includes(selected.type)||selected.size>5*1024*1024){file.value='';preview.hidden=true;alert('Escolha uma foto JPG, PNG ou WebP de até 5 MB.');return}preview.src=URL.createObjectURL(selected);preview.hidden=false;fileLabel.querySelector('span:last-of-type').textContent=selected.name});
 const publish=btn('Publicar no mural  →',null,'primary community-publish');publish.type='submit';const publishStatus=el('p','message','');
 composer.append(composerTitle,caption,safetyNote,fileLabel,preview,publish,publishStatus);
 composer.addEventListener('submit',async e=>{
  e.preventDefault();const selected=file.files?.[0];if(!selected){publishStatus.textContent='Escolha uma foto para compartilhar.';return}
  if(selected.size>5*1024*1024){publishStatus.textContent='A foto deve ter até 5 MB.';return}
  publish.disabled=true;publish.textContent='Enviando foto…';
  try{
   const signed=await youthCall('community_upload_url',{content_type:selected.type,size:selected.size});
   const {error:uploadError}=await db.storage.from('youth-community-media').uploadToSignedUrl(signed.path,signed.token,selected,{contentType:selected.type,cacheControl:'3600',upsert:false});
   if(uploadError)throw uploadError;
   await youthCall('community_create_post',{image_path:signed.path,caption:caption.value.trim()});
   composer.reset();preview.hidden=true;preview.removeAttribute('src');fileLabel.querySelector('span:last-of-type').textContent='Escolher uma foto para acompanhar sua publicação';
   publishStatus.textContent='Seu momento foi publicado!';
   await renderYouthCommunity();
  }catch(error){publishStatus.textContent=error.message;publish.disabled=false;publish.textContent='Publicar no mural  →'}
 });
 const createPanel=el('section','community-create-panel');
 const createPanelHead=el('div','community-create-panel-heading');const createPanelTitle=el('div');createPanelTitle.append(el('span','eyebrow','NOVA PUBLICAÇÃO'),el('h3','','Compartilhe com a juventude'));createPanelHead.append(createPanelTitle);const closeCreate=btn('← Voltar ao mural',()=>showCommunityView('mural'),'secondary small-button');createPanelHead.append(closeCreate);createPanel.append(createPanelHead,composer);
 const weekly=data.weekly_devotional;
 const weeklyCard=el('section','panel weekly-devotional-feature');
 weeklyCard.append(el('span','eyebrow','DESTAQUE DA SEMANA'),el('h3','',weekly?.title||'Devocional da semana'),el('small','',weekly?((weekly.participants?.display_name||'Juventude')+' • '+weekly.scripture_reference):'Aguardando o primeiro devocional aprovado'));
 weeklyCard.append(el('p','',weekly?.body||'Quando um devocional for aprovado pela liderança, ele será sorteado para inspirar toda a juventude durante a semana.'));
 if(weekly?.participants?.display_name)weeklyCard.append(el('small','muted','Compartilhado por '+weekly.participants.display_name));

 const studySection=el('section','panel study-reflection-section');
 studySection.append(el('span','eyebrow','ESTUDO DE SEXTA'),el('h3','','O que ficou no seu coração?'),el('p','muted','Depois do estudo, registre o que você aprendeu. A liderança vai ler e aprovar sua participação para liberar XP.'));
 if(data.study_sessions?.length){
  data.study_sessions.forEach(study=>{
   const existing=(data.study_reflections||[]).find(x=>x.session_id===study.id),card=el('div','study-reflection-card');
   card.append(el('strong','',study.title||'Estudo da juventude'),el('small','muted',new Date(study.starts_at).toLocaleDateString('pt-BR')));
   if(existing){const stateText=existing.status==='approved'?'Aprovada • +'+existing.awarded_points+' XP':existing.status==='needs_revision'?'A liderança pediu para você complementar sua reflexão.':'Enviada • aguardando leitura da liderança';card.append(el('p','engagement-status status-'+existing.status,stateText));if(existing.status==='needs_revision'){const edit=el('textarea','');edit.rows=4;edit.maxLength=1800;edit.value=existing.reflection;const save=btn('Enviar novamente',async()=>{save.disabled=true;try{await youthCall('submit_study_reflection',{session_id:study.id,reflection:edit.value.trim()});await renderYouthCommunity()}catch(e){alert(e.message);save.disabled=false}},'primary small-button');card.append(edit,save)}}
   else{const reflection=el('textarea','');reflection.rows=4;reflection.maxLength=1800;reflection.placeholder='Escreva com suas palavras o que aprendeu, uma atitude que deseja praticar ou uma dúvida que ficou…';const send=btn('Enviar reflexão',async()=>{send.disabled=true;try{await youthCall('submit_study_reflection',{session_id:study.id,reflection:reflection.value.trim()});await renderYouthCommunity()}catch(e){alert(e.message);send.disabled=false}},'primary small-button');card.append(reflection,send)}
   studySection.append(card);
  });
 }else studySection.append(el('p','empty-state','Quando um estudo recente for encerrado, a reflexão aparecerá aqui por até 14 dias.'));
 const devotionalForm=el('form','panel youth-devotional-form');
 devotionalForm.append(el('span','eyebrow','SUA VOZ TAMBÉM EDIFICA'),el('h3','','Compartilhe um devocional'),el('p','muted','Escreva uma reflexão bíblica sua. A liderança revisa antes de publicar e pode sortear um destaque por semana.'));
 const devotionalTitle=el('input','');devotionalTitle.maxLength=120;devotionalTitle.placeholder='Título do devocional';devotionalTitle.required=true;
 const devotionalReference=el('input','');devotionalReference.maxLength=120;devotionalReference.placeholder='Referência bíblica (ex.: Salmo 23:1)';devotionalReference.required=true;
 const devotionalBody=el('textarea','');devotionalBody.rows=5;devotionalBody.maxLength=2200;devotionalBody.placeholder='O que esse texto ensina? Como podemos viver isso no dia a dia?';devotionalBody.required=true;
 const devotionalSend=btn('Enviar para revisão  →',null,'primary');devotionalSend.type='submit';const devotionalStatus=el('p','message','');
 devotionalForm.append(devotionalTitle,devotionalReference,devotionalBody,devotionalSend,devotionalStatus);
 devotionalForm.addEventListener('submit',async e=>{e.preventDefault();devotionalSend.disabled=true;try{const result=await youthCall('submit_devotional',{title:devotionalTitle.value,scripture_reference:devotionalReference.value,body:devotionalBody.value});devotionalForm.reset();devotionalStatus.textContent=result.message||'Enviado para revisão!'}catch(error){devotionalStatus.textContent=error.message}finally{devotionalSend.disabled=false}});

 const feedTitle=el('div','community-feed-heading');feedTitle.append(el('h3','','Momentos da juventude'),el('span','community-feed-count',String((data.posts||[]).length)+' publicações'));feed.append(feedTitle);
 const feedSort=el('div','community-feed-sort');
 const renderedPosts=[];
 const sortRecent=btn('Recentes',()=>setFeedSort('recent'),'community-sort-button is-active');
 const sortPopular=btn('Em alta',()=>setFeedSort('popular'),'community-sort-button');
 function setFeedSort(mode){
  const ordered=renderedPosts.slice().sort((a,b)=>mode==='popular'?(Number(b.post.likes_count||0)+Number(b.post.comments_count||0)*2)-(Number(a.post.likes_count||0)+Number(a.post.comments_count||0)*2)||new Date(b.post.created_at)-new Date(a.post.created_at):new Date(b.post.created_at)-new Date(a.post.created_at));
  ordered.forEach(item=>feed.append(item.card));
  sortRecent.classList.toggle('is-active',mode==='recent');sortPopular.classList.toggle('is-active',mode==='popular');
 }
 feedSort.append(el('span','community-feed-sort-label','Ver:'),sortRecent,sortPopular);feed.append(feedSort);
 const emptyState=!data.posts?.length?el('div','panel community-empty community-empty-welcome'):null;if(emptyState)emptyState.append(el('strong','','Esse espaço também é seu.'),el('p','','Compartilhe um momento, uma descoberta ou algo bom da sua semana. Toda boa conversa começa de algum lugar.'));if(emptyState)feed.append(emptyState);
 (data.posts||[]).forEach(post=>{
  const card=el('article','panel community-post'),top=el('div','community-post-top'),avatar=el('span','community-post-avatar',(post.name||'J').trim().slice(0,1).toUpperCase()),identity=el('div','community-post-identity');card.id='community-post-'+post.id;
  const createdAt=new Date(post.created_at),now=new Date(),sameDay=createdAt.toDateString()===now.toDateString(),yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1).toDateString()===createdAt.toDateString();
  const dateLabel=sameDay?'Hoje · '+createdAt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):yesterday?'Ontem · '+createdAt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):createdAt.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})+' · '+createdAt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  identity.append(el('strong','',post.name||'Participante'),el('small','community-post-date','Compartilhou um momento · '+dateLabel));
  const report=btn('⋯',async()=>{if(!confirm('Deseja denunciar esta publicação à liderança?'))return;try{await youthCall('community_report',{post_id:post.id,reason:'other',details:'Denúncia enviada pelo mural.'});report.textContent='Enviado';report.disabled=true;alert('Obrigado. A liderança poderá revisar esta publicação.')}catch(e){alert(e.message)}},'secondary small-button community-report');
  report.setAttribute('aria-label','Mais opções da publicação');
  top.append(avatar,identity,report);card.append(top);
  if(post.caption){const captionText=el('p','community-post-caption',post.caption);card.append(captionText)}
  if(post.image_url){const media=el('div','community-post-media'),photo=el('img','community-post-image');photo.src=post.image_url;photo.alt='Foto compartilhada por '+(post.name||'participante');photo.loading='lazy';media.append(photo);
   media.classList.add('community-photo-zoomable');media.tabIndex=0;media.setAttribute('role','button');media.setAttribute('aria-label','Ampliar foto da publicação');
   const openPhoto=()=>{
    if(document.querySelector('.community-photo-lightbox'))return;
    const overlay=el('div','community-photo-lightbox'),stage=el('div','community-photo-lightbox-stage'),large=el('img','community-photo-lightbox-image'),close=btn('×',closePhoto,'community-photo-lightbox-close');
    function closePhoto(){overlay.remove();document.removeEventListener('keydown',onEscape)}
    function onEscape(event){if(event.key==='Escape')closePhoto()}
    large.src=post.image_url;large.alt=photo.alt;close.type='button';close.setAttribute('aria-label','Fechar foto ampliada');
    stage.append(large);overlay.append(close,stage);overlay.addEventListener('click',event=>{if(event.target===overlay)closePhoto()});
    document.addEventListener('keydown',onEscape);document.body.append(overlay);close.focus();
   };
   media.addEventListener('click',openPhoto);media.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPhoto()}});
   card.append(media)}
  const actions=el('div','community-post-actions');
  const like=btn((post.liked_by_me?'♥':'♡')+' Curtir · '+(post.likes_count||0),async()=>{like.disabled=true;try{await youthCall('community_like',{post_id:post.id,liked:!post.liked_by_me});await renderYouthCommunity()}catch(e){alert(e.message);like.disabled=false}},post.liked_by_me?'community-action is-liked':'community-action');like.title=post.liked_by_me?'Descurtir':'Curtir';
  const commentsButton=btn('▤ Comentar · '+(post.comments_count||0),async()=>{commentsButton.disabled=true;try{if(!conversation.hidden){conversation.hidden=true;commentsButton.classList.remove('is-active');commentsButton.textContent='▤ Comentar · '+(post.comments_count||0);return}const full=await youthCall('community_comments',{post_id:post.id});conversation.replaceChildren();(full.comments||[]).forEach(c=>{const line=el('p','community-comment');line.append(el('strong','',c.name+': '),document.createTextNode(c.body));conversation.append(line)});if(!full.comments?.length)conversation.append(el('p','muted community-no-comments','Seja o primeiro a comentar este momento.'));conversation.append(commentTools,commentForm);conversation.hidden=false;commentsButton.classList.add('is-active');commentsButton.textContent='▤ Fechar comentários · '+(post.comments_count||0);commentInput.focus()}catch(e){alert(e.message)}finally{commentsButton.disabled=false}},'community-action community-comment-trigger');commentsButton.title='Comentar';
  const sharePost=btn('↗',async()=>{const shareUrl=new URL(location.href);shareUrl.searchParams.set('community_post',post.id);const shareData={title:'Mural da juventude • IPR Soifortes',text:(post.name||'Alguém da juventude')+' compartilhou um momento no mural: '+(post.caption||'Confira no Soifortes.'),url:shareUrl.toString()};try{if(navigator.share)await navigator.share(shareData);else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(shareData.text+'\\n'+shareData.url);sharePost.textContent='✓';setTimeout(()=>sharePost.textContent='↗',2200)}else window.prompt('Copie o link para compartilhar',shareData.url)}catch(error){if(error?.name!=='AbortError')alert('Não foi possível compartilhar agora.')}},'community-action community-share');sharePost.title='Compartilhar';
  actions.append(like,commentsButton,sharePost);card.append(actions);
  const conversation=el('div','community-conversation');conversation.hidden=true;
  (post.comments||[]).forEach(c=>{const line=el('p','community-comment');line.append(el('strong','',c.name+': '),document.createTextNode(c.body));conversation.append(line)});
  const commentForm=el('form','community-comment-form'),commentInput=el('input');commentInput.type='text';commentInput.maxLength=500;commentInput.placeholder='Escreva um comentário…';commentInput.required=true;
  const emojiToggle=btn('☺',()=>emojiTray.hidden=!emojiTray.hidden,'community-emoji-toggle');emojiToggle.type='button';emojiToggle.title='Adicionar figurinha';
  const emojiTray=el('div','community-emoji-tray');emojiTray.hidden=true;
  ['❤️','🙏','🙌','😂','😍','👏','✨','💜'].forEach(emoji=>{const e=btn(emoji,()=>{commentInput.value+=emoji;commentInput.focus()},'community-emoji');e.type='button';emojiTray.append(e)});
  const sendComment=btn('Enviar',null,'primary small-button community-send-comment');sendComment.type='submit';commentForm.append(commentInput,emojiToggle,sendComment);
  const commentTools=el('div','community-comment-tools');commentTools.append(emojiTray);
  commentForm.addEventListener('submit',async e=>{e.preventDefault();const message=commentInput.value.trim();if(message.length<2)return;sendComment.disabled=true;try{await youthCall('community_comment',{post_id:post.id,message});commentInput.value='';const full=await youthCall('community_comments',{post_id:post.id});conversation.replaceChildren();(full.comments||[]).forEach(c=>{const line=el('p','community-comment');line.append(el('strong','',c.name+': '),document.createTextNode(c.body));conversation.append(line)});conversation.append(commentForm);conversation.hidden=false;post.comments_count=(full.comments||[]).length;commentsButton.classList.add('is-active');commentsButton.textContent='▤ Fechar comentários · '+post.comments_count}catch(e){alert(e.message)}finally{sendComment.disabled=false}});
  conversation.append(commentTools,commentForm);card.append(conversation);renderedPosts.push({card,post});
 });
 setFeedSort('recent');
 const muralView=el('section','community-view community-mural-view');muralView.append(feed);
 const communityPrompts=[
  'Qual foi uma coisa boa que aconteceu com você nesta semana?',
  'Que música você está ouvindo bastante ultimamente?',
  'Tem algum versículo ou frase que ficou na sua cabeça esses dias?',
  'O que você gostaria que a juventude fizesse junto no próximo encontro?',
  'Qual foi uma atitude simples de alguém que fez diferença no seu dia?',
  'Se pudesse indicar um filme, série ou livro para a galera, qual seria?',
  'O que você aprendeu recentemente e gostaria de dividir?',
  'Qual lembrança de um encontro da juventude sempre faz você sorrir?',
  'Tem algum motivo de gratidão que você quer compartilhar hoje?',
  'O que ajuda você a recarregar as energias depois de uma semana corrida?' ];
 const dayNumber=Math.floor((new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())-new Date(new Date().getFullYear(),0,1))/86400000);
 const dailyPrompt=communityPrompts[dayNumber%communityPrompts.length];
 const promptCard=el('section','community-prompt-card');
 const promptCopy=el('div','community-prompt-copy');
 promptCopy.append(el('span','eyebrow','UM PAPO PRA COMEÇAR'),el('h3','','Se quiser, comece por aqui.'),el('p','',dailyPrompt),el('small','','Responda do seu jeito e escolha uma foto para compartilhar no mural.'));
 const promptAction=btn('Puxar esse papo  →',()=>{caption.value=dailyPrompt+'\\n\\n';showCommunityView('create');caption.focus()},'community-prompt-action');
 promptCard.append(promptCopy,promptAction);
 const createView=el('section','community-view community-create-view');createView.hidden=true;createView.append(createPanel);
 const extrasView=el('section','community-view community-extras-view');extrasView.hidden=true;extrasView.append(weeklyCard,studySection,devotionalForm);
 const chatView=el('section','community-view community-chat-view');
 const chatPanel=el('section','panel community-chat-panel');
 const chatTop=el('div','community-chat-top'),chatIdentity=el('div','community-chat-identity');
 const chatMark=el('span','community-chat-mark','✦'),chatTitle=el('strong','','Juventude Ipê Soifortes'),chatSubtitle=el('small','','Grupo geral · Todo mundo junto');
 chatIdentity.append(chatTitle,chatSubtitle);chatTop.append(chatMark,chatIdentity);
 const chatMessagesBox=el('div','community-chat-messages');chatMessagesBox.setAttribute('role','log');chatMessagesBox.setAttribute('aria-live','polite');chatMessagesBox.setAttribute('aria-label','Mensagens do grupo da juventude');chatMessagesBox.append(el('p','community-chat-loading','Carregando conversa…'));
 const chatStatus=el('p','community-chat-status','');
 const chatForm=el('form','community-chat-form');
 const chatInput=el('textarea','community-chat-input');chatInput.rows=1;chatInput.maxLength=1200;chatInput.placeholder='Mensagem para a juventude…';chatInput.setAttribute('aria-label','Escreva uma mensagem');
 const chatSend=btn('➤',null,'community-chat-send');chatSend.type='submit';chatSend.setAttribute('aria-label','Enviar mensagem');
 chatForm.append(chatInput,chatSend);chatPanel.append(chatTop,chatMessagesBox,chatStatus,chatForm);chatView.append(chatPanel);
 let lastChatMessageId=null;
 function paintChatMessages(messages,forceBottom=false){
  const nearBottom=chatMessagesBox.scrollHeight-chatMessagesBox.scrollTop-chatMessagesBox.clientHeight<110;
  chatMessagesBox.replaceChildren();
  if(!messages.length){chatMessagesBox.append(el('div','community-chat-empty', 'A conversa começa aqui. Dê um oi para a juventude!'));lastChatMessageId=null;return}
  messages.forEach(message=>{
   const mine=message.participant_id===state.youth?.id;
   const row=el('div','community-chat-row'+(mine?' is-mine':''));
   const avatar=el('span','community-chat-avatar',(message.name||'J').trim().slice(0,1).toUpperCase());
   const bubble=el('div','community-chat-bubble');
   if(!mine)bubble.append(el('strong','community-chat-name',message.name||'Participante'));
   bubble.append(el('p','community-chat-body',message.body));
   const created=new Date(message.created_at),timeLabel=created.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),stamp=created.toDateString()===new Date().toDateString()?timeLabel:created.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' · '+timeLabel;
   bubble.append(el('small','community-chat-time',stamp));
   if(state.adminParticipantMode){const moderate=btn('Ocultar',async()=>{if(!confirm('Ocultar esta mensagem para todos?'))return;moderate.disabled=true;try{await youthCall('community_chat_hide_message',{message_id:message.id});await refreshCommunityChat(true)}catch(error){alert(error.message);moderate.disabled=false}},'community-chat-hide');moderate.type='button';bubble.append(moderate)}
   if(mine)row.append(bubble);else row.append(avatar,bubble);
   chatMessagesBox.append(row);
  });
  lastChatMessageId=messages[messages.length-1]?.id||null;
  if(forceBottom||nearBottom)chatMessagesBox.scrollTop=chatMessagesBox.scrollHeight;
 }
 async function refreshCommunityChat(forceBottom=false){
  try{
   const result=await youthCall('community_chat');
   if(result.restricted)return;
   const messages=result.messages||[],latest=messages[messages.length-1]?.id||null;
   if(forceBottom||latest!==lastChatMessageId)paintChatMessages(messages,forceBottom||lastChatMessageId===null);
   chatStatus.textContent='';
  }catch(error){chatStatus.textContent=error.message||'Não foi possível atualizar a conversa.'}
 }
 chatForm.addEventListener('submit',async event=>{
  event.preventDefault();const message=chatInput.value.trim();if(!message)return;
  chatSend.disabled=true;chatStatus.textContent='Enviando…';
  try{await youthCall('community_send_message',{message});chatInput.value='';await refreshCommunityChat(true);chatInput.focus()}
  catch(error){chatStatus.textContent=error.message||'Não foi possível enviar sua mensagem.'}
  finally{chatSend.disabled=false}
 });
 chatInput.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();chatForm.requestSubmit()}});
 const communityTabs=el('nav','community-section-tabs');communityTabs.setAttribute('aria-label','Seções da comunidade');
 const tabChat=btn('Conversa',()=>showCommunityView('chat'),'community-section-tab is-active');
 const tabMural=btn('Publicações',()=>showCommunityView('mural'),'community-section-tab');
 const tabExtras=btn('Estudos e enquetes',()=>showCommunityView('extras'),'community-section-tab');
 communityTabs.append(tabChat,tabMural,tabExtras);
 function showCommunityView(view){
  chatView.hidden=view!=='chat';muralView.hidden=view!=='mural';createView.hidden=view!=='create';extrasView.hidden=view!=='extras';communityTabs.hidden=view==='create';
  tabChat.classList.toggle('is-active',view==='chat');tabMural.classList.toggle('is-active',view==='mural'||view==='create');tabExtras.classList.toggle('is-active',view==='extras');
  communityToolsMenu.hidden=true;communityToolsToggle.setAttribute('aria-expanded','false');
  if(view==='create')caption.focus();if(view==='chat')chatInput.focus();
 }
 if(emptyState){const startPosting=btn('Compartilhar primeiro momento  →',()=>showCommunityView('create'),'primary small-button community-empty-action');emptyState.append(startPosting)}
 muralView.insertBefore(promptCard,feed);
 const communityTools=el('div','community-tools-fab');
 const communityToolsMenu=el('div','community-tools-fab-menu');communityToolsMenu.hidden=true;
 const publishShortcut=btn('＋  Publicar no mural',()=>showCommunityView('create'),'community-tools-fab-item');communityToolsMenu.append(publishShortcut);
 const extrasShortcut=btn('✦  Estudos e devocionais',()=>showCommunityView('extras'),'community-tools-fab-item');communityToolsMenu.append(extrasShortcut);
 const communityToolsToggle=btn('＋',()=>{communityToolsMenu.hidden=!communityToolsMenu.hidden;communityToolsToggle.setAttribute('aria-expanded',String(!communityToolsMenu.hidden))},'community-tools-fab-toggle');communityToolsToggle.type='button';communityToolsToggle.setAttribute('aria-label','Abrir opções da comunidade');communityToolsToggle.setAttribute('aria-expanded','false');
 communityTools.append(communityToolsMenu,communityToolsToggle);
 box.append(communityTabs,chatView,muralView,createView,extrasView);
 document.body.append(communityTools);
 showCommunityView('chat');
 await refreshCommunityChat(true);
 if(communityChatPollTimer)clearInterval(communityChatPollTimer);
 if(!$('youth-community').hidden)communityChatPollTimer=setInterval(()=>{if(document.visibilityState==='visible'&&!chatView.hidden)refreshCommunityChat(false)},6500);
 

 const pollSection=el('section','panel community-polls-section');pollSection.append(el('h3','','Enquetes da juventude'),el('p','muted','Escolha uma opção. Você pode alterar seu voto enquanto a enquete estiver aberta.'));
 if(!data.polls?.length)pollSection.append(el('p','empty-state','Não há enquetes abertas no momento.'));
 (data.polls||[]).forEach(poll=>{
  const card=el('article','community-poll-card');
  card.append(el('strong','',poll.question));
  if(poll.description)card.append(el('p','muted community-poll-description',poll.description));
  const options=el('div','community-poll-options');
  (poll.options||[]).slice().sort((a,b)=>Number(b.votes||0)-Number(a.votes||0)).forEach((option,index)=>{
   const votes=Number(option.votes||0);
   const line=el('div','community-poll-option-row'+(index===0&&votes>0?' is-leading':'')+(poll.my_vote===option.id?' is-selected':''));
   const vote=btn((poll.my_vote===option.id?'✓ ':'')+option.label,async()=>{vote.disabled=true;try{await youthCall('vote_poll',{poll_id:poll.id,option_id:option.id});await renderYouthCommunity()}catch(e){alert(e.message);vote.disabled=false}},'community-poll-option-vote');
   vote.setAttribute('aria-label','Votar em '+option.label);
   const count=el('span','community-poll-vote-count',String(votes));
   count.setAttribute('aria-label',votes+' votos');
   line.append(vote,count);
   options.append(line);
  });
  card.append(options);if(poll.my_vote)card.append(el('small','community-voted-note','Seu voto foi registrado. Você pode alterá-lo enquanto a enquete estiver aberta.'));
  pollSection.append(card);
 });
 muralView.insertBefore(pollSection,feed);
  if(data.polls?.length){const pollsShortcut=btn('▤  Ver enquetes',()=>{showCommunityView('mural');pollSection.scrollIntoView({behavior:'smooth',block:'start'})},'community-tools-fab-item');communityToolsMenu.append(pollsShortcut);}
 const form=el('form','panel community-question-form');form.append(el('h3','','Falar em particular com a liderança'),el('p','muted','Envie uma pergunta, sugestão ou pedido de oração. Sua mensagem será identificada e ficará visível somente à liderança autorizada.'));
 const category=el('select');[['question','Tenho uma pergunta'],['prayer','Pedido de oração'],['suggestion','Quero dar uma sugestão'],['other','Outro assunto']].forEach(([v,l])=>category.add(new Option(l,v)));
 const message=el('textarea');message.rows=4;message.maxLength=2000;message.required=true;message.placeholder='Escreva aqui. Compartilhe somente o que se sentir confortável em dividir.';
 const send=btn('Enviar para a liderança',null,'primary');send.type='submit';const status=el('p','message','');form.append(category,message,send,status);
 form.addEventListener('submit',async e=>{e.preventDefault();if(message.value.trim().length<3){status.textContent='Escreva um pouco mais para enviar.';return}send.disabled=true;try{await youthCall('send_question',{category:category.value,message:message.value.trim()});message.value='';status.textContent='Mensagem enviada. A liderança poderá responder por aqui.';await renderYouthCommunity()}catch(error){status.textContent=error.message;send.disabled=false}});
 extrasView.append(form);
 const history=el('section','panel community-my-questions');history.append(el('h3','','Minhas mensagens à liderança'));
 if(!data.questions?.length)history.append(el('p','empty-state','Você ainda não enviou mensagens.'));
 (data.questions||[]).forEach(q=>{const card=el('article','community-my-question');card.append(el('strong','',({question:'Pergunta',prayer:'Pedido de oração',suggestion:'Sugestão',other:'Mensagem'})[q.category]||'Mensagem'),el('p','',q.message),el('small','',q.status==='answered'?'Respondida':q.status==='in_progress'?'Em acompanhamento':q.status==='closed'?'Encerrada':'Aguardando a liderança'));if(q.response){const answer=el('div','community-leader-response');answer.append(el('strong','','Resposta da liderança'),el('p','',q.response));card.append(answer)}history.append(card)});
 extrasView.append(history);
}

function applyJourneySkin(points){
 const levels=[{name:'semente',min:0},{name:'broto',min:100},{name:'raiz',min:250},{name:'luz',min:500},{name:'chama',min:800},{name:'farol',min:1200}];
 const level=[...levels].reverse().find(x=>Number(points||0)>=x.min)||levels[0];
 const view=$('youth-view');if(view)view.dataset.journeyLevel=level.name;
}
function renderReadingLibrary(box,arr){
 box.replaceChildren();
 const groups=[['favorites','♥ Favoritos',arr.filter(x=>x.is_favorite)],['later','▣ Ler depois',arr.filter(x=>x.read_later)],['completed','✓ Concluídos',arr.filter(x=>x.completed)]];
 groups.forEach(([key,label,items])=>{const section=el('details','reading-library-group'),heading=el('summary','',label+' · '+items.length);section.append(heading);if(!items.length)section.append(el('p','muted','Nenhum conteúdo nesta lista ainda.'));items.forEach(item=>{const c=item.content;if(!c)return;const row=el('article','reading-library-item'),info=el('div','reading-library-item-info');info.append(el('strong','',c.title||'Leitura'),el('small','',c.content_type==='study'?'Estudo bíblico':c.content_type==='devotional'?'Devocional':'Conteúdo'));if(item.progress_percent>0&&!item.completed)info.append(el('small','',item.progress_percent+'% lido'));if(item.reflection)info.append(el('p','',item.reflection));const open=btn('Abrir leitura →',()=>openSpiritualReader(c,c.content_type==='study'?'study':c.content_type==='devotional'?'word':'verses').catch(e=>alert(e.message)),'primary small-button');row.append(info,open);section.append(row)});box.append(section)});
 if(!arr.length)box.append(el('p','empty-state','Sua biblioteca está vazia. Abra um estudo ou devocional e use Favoritar ou Ler depois para guardá-lo aqui.'));
}
function getYouthAgeGroup(profile){
 const raw=profile?.birth_date;
 if(!raw)return null;
 const birth=new Date(String(raw).slice(0,10)+'T12:00:00');
 if(Number.isNaN(birth.getTime()))return null;
 const today=new Date();
 let age=today.getFullYear()-birth.getFullYear();
 if(today.getMonth()<birth.getMonth()||(today.getMonth()===birth.getMonth()&&today.getDate()<birth.getDate()))age--;
 if(age<15||age>30)return null;
 return age<=17?'15-17':age<=24?'18-24':'25-30';
}
function renderAgeJourney(profile,mount){
 const group=getYouthAgeGroup(profile);
 const plans={
  '15-17':[
   {title:'Descubra algo novo na Palavra',description:'Escolha um ensinamento de Jesus e pense em como viver isso na escola, em casa ou com seus amigos.',actions:[['Ler um devocional','word'],['Conversar no mural','community'],['Ver estudos','study']]},
   {title:'Sua fé também aparece nas atitudes',description:'Nesta semana, pratique uma atitude de cuidado, convide alguém para participar e compartilhe o que aprendeu.',actions:[['Participar do mural','community'],['Ver Movimento','movement'],['Explorar conteúdos','explore']]}
  ],
  '18-24':[
   {title:'Fé para as escolhas da vida real',description:'Separe um momento para pensar em uma decisão, um relacionamento ou um plano que precisa de direção e sabedoria.',actions:[['Aprofundar nos estudos','study'],['Registrar reflexão','community'],['Fortalecer hábitos','movement']]},
   {title:'Transforme intenção em atitude',description:'Escolha um hábito para fortalecer, participe de uma conversa e dê um passo concreto no propósito que Deus colocou no seu coração.',actions:[['Ver devocionais','word'],['Participar do mural','community'],['Ver Movimento','movement']]}
  ],
  '25-30':[
   {title:'Sua fé também precisa acompanhar sua rotina',description:'Entre trabalho, responsabilidades e relacionamentos, reserve um espaço intencional para Deus e para a comunhão.',actions:[['Aprofundar na Palavra','study'],['Compartilhar uma reflexão','community'],['Cuidar da constância','movement']]},
   {title:'Maturidade que se transforma em cuidado',description:'Pense em como sua experiência pode fortalecer alguém. Um conselho, uma presença ou um gesto de serviço pode fazer diferença.',actions:[['Incentivar alguém no mural','community'],['Ver devocionais','word'],['Participar do Movimento','movement']]}
  ]
 };
 const fallback={title:'Um passo de cada vez',description:'Escolha um conteúdo, participe da comunidade e encontre uma forma prática de viver sua fé nesta semana.',actions:[['Ver devocionais','word'],['Participar do mural','community'],['Explorar conteúdos','explore']]};
 const choices=group?plans[group]:[fallback];
 const week=Math.floor(Date.now()/604800000);
 const mission=choices[((week%choices.length)+choices.length)%choices.length];
 const card=el('section','panel age-journey-card');
 const top=el('div','age-journey-top');
 top.append(el('span','eyebrow','UMA CAMINHADA COM A SUA FASE DE VIDA'),el('span','age-journey-age',group?group.replace('-',' a ')+' anos':'PARA VOCÊ'));
 card.append(top,el('h3','',mission.title),el('p','age-journey-description',mission.description));
 const actions=el('div','age-journey-actions');
 mission.actions.forEach(([label,section])=>actions.append(btn(label+' →',()=>youthSection(section).catch(error=>alert(error.message)),'age-journey-action')));
 card.append(actions);
 mount.append(card);
}
async function youthSection(name){
 if(name!=='community'&&communityChatPollTimer){clearInterval(communityChatPollTimer);communityChatPollTimer=null}
 document.body.classList.toggle('community-tools-active',name==='community');
 if(name==='explore'){
  $('youth-view').classList.remove('youth-home-active');
  document.querySelectorAll('.youth-section').forEach(s=>s.hidden=s.id!=='youth-explore');
  document.querySelectorAll('[data-youth]').forEach(b=>b.classList.toggle('active',b.dataset.youth==='explore'));
  return;
 }
 $('youth-view').classList.toggle('youth-home-active',name==='home');
 if(name==='movement'){document.querySelectorAll('.youth-section').forEach(s=>s.hidden=s.id!=='youth-movement');document.querySelectorAll('[data-youth]').forEach(b=>b.classList.toggle('active',b.dataset.youth===name));await renderMovement();return}
 if(name==='community'){document.querySelectorAll('.youth-section').forEach(s=>s.hidden=s.id!=='youth-community');document.querySelectorAll('[data-youth]').forEach(b=>b.classList.toggle('active',b.dataset.youth===name));await renderYouthCommunity();return}
 document.querySelectorAll('.youth-section').forEach(s=>s.hidden=s.id!=='youth-'+name);
 document.querySelectorAll('[data-youth]').forEach(b=>b.classList.toggle('active',b.dataset.youth===name));
 const data=await youthCall(name==='library'?'reading_library':name);
 const acknowledgementById=new Map((data.acknowledgements||[]).map(x=>[x.announcement_id,x]));
 if(name==='profile'){
  const p=data.profile||{},g=data.progress||{};state.youthProfile=p;$('youth-birth-date').value=p.birth_date_self_reported?p.birth_date||'':'';
  const progress=$('youth-progress-summary');progress.replaceChildren();
  const totalPoints=Number(g.points||0),dailyDays=Number(g.daily_access_streak||0),levels=[{name:'Semente',icon:'🌱',min:0,next:100},{name:'Broto',icon:'🌿',min:100,next:250},{name:'Raiz',icon:'🌳',min:250,next:500},{name:'Luz',icon:'✨',min:500,next:800},{name:'Chama',icon:'🔥',min:800,next:1200},{name:'Farol',icon:'🏆',min:1200,next:1200}],level=[...levels].reverse().find(x=>totalPoints>=x.min)||levels[0],nextLevel=levels[levels.indexOf(level)+1],percent=nextLevel?Math.min(100,Math.round((totalPoints-level.min)/(nextLevel.min-level.min)*100)):100;
  applyJourneySkin(totalPoints);
  const journeyBox=$('youth-profile-journey');if(journeyBox){journeyBox.replaceChildren();const card=el('section','journey-level-card profile-journey-card');card.append(el('span','journey-level-icon',level.icon));const copy=el('div','journey-level-copy');copy.append(el('span','eyebrow','SUA JORNADA'),el('h3','',level.name),el('p','',nextLevel?(nextLevel.min-totalPoints)+' XP para '+nextLevel.name:'Você chegou ao nível máximo!'));card.append(copy,el('strong','',totalPoints+' XP'));const track=el('div','journey-level-track'),fill=el('span');fill.style.width=percent+'%';track.append(fill);card.append(track);journeyBox.append(card)}
  const streakCard=el('section','profile-streak-card');const streakMark=el('span','profile-streak-mark','🔥'),streakCopy=el('div','profile-streak-copy');streakCopy.append(el('span','eyebrow','SUA CONSTÂNCIA'),el('h3','',dailyDays+' '+(dailyDays===1?'dia seguido':'dias seguidos')),el('p','',dailyDays>1?'Você está construindo uma rotina. Volte amanhã para manter sua sequência!':dailyDays===1?'Boa! Seu primeiro dia está contado. Amanhã tem mais!':'Entre no Soifortes todos os dias para começar sua sequência.'));streakCard.append(streakMark,streakCopy);progress.append(streakCard);
  const stats=[['Pontos acumulados',totalPoints],['Ofensiva de participação',String(g.participation_streak||0)+' dias'],['Ofensiva de presença',String(g.attendance_streak||0)+' dias'],['Conteúdos concluídos',g.completed_contents||0]];
  stats.forEach(([label,value])=>{const item=el('div','progress-stat'),strong=el('strong','',String(value)),small=el('small','',label);item.append(strong,small);progress.append(item)});
  const rules=data.gamification_rules||[],ruleMap=new Map(rules.map(x=>[x.activity_key,x.label])),routes={daily_access:'home',attendance_present:'home',devotional_complete:'word',devotional_share:'community',study_complete:'study',study_reflection:'community',verse_complete:'verses',video_complete:'videos',movement_exercise:'movement',movement_challenge_complete:'movement'};
  const xpHistory=el('section','profile-xp-history'),historyHeading=el('div','profile-xp-heading');historyHeading.append(el('span','eyebrow','SEU PROGRESSO'),el('h3','','De onde vieram seus XP?'));xpHistory.append(historyHeading);
  const events=data.recent_events||[];if(events.length){const list=el('div','profile-xp-list');events.slice(0,8).forEach(event=>{const row=el('div','profile-xp-row'),copy=el('div','profile-xp-row-copy'),date=event.activity_date?new Date(event.activity_date+'T12:00:00').toLocaleDateString('pt-BR'):'Atividade registrada';copy.append(el('strong','',ruleMap.get(event.activity_key)||({daily_access:'Acesso diário',attendance_present:'Presença no encontro',devotional_complete:'Devocional concluído',devotional_share:'Devocional compartilhado',study_complete:'Estudo concluído',study_reflection:'Reflexão do estudo',verse_complete:'Versículo lido',video_complete:'Vídeo assistido',movement_exercise:'Movimento concluído',movement_challenge_complete:'Desafio Movimento concluído'}[event.activity_key]||'Participação')),el('small','',date));row.append(copy,el('b','', '+'+event.points+' XP'));list.append(row)});xpHistory.append(list)}else xpHistory.append(el('p','profile-xp-empty','Suas primeiras conquistas vão aparecer aqui. Comece por um devocional, um estudo ou um desafio!'));
  progress.append(xpHistory);
  const guide=el('details','profile-xp-guide'),guideSummary=el('summary','');guideSummary.append(el('span','','Como ganhar mais XP'),el('span','profile-guide-chevron','⌄'));guide.append(guideSummary);const guideList=el('div','profile-xp-guide-list');
  if(rules.length){rules.forEach(rule=>{const row=el('div','profile-xp-guide-row'),copy=el('div','profile-xp-guide-copy');copy.append(el('strong','',rule.label||'Atividade'),el('small','','Some pontos ao concluir esta atividade.'));row.append(copy,el('b','', '+'+Number(rule.points||0)+' XP'));const route=routes[rule.activity_key];if(route)row.append(btn('Abrir →',()=>youthSection(route),'secondary small-button'));guideList.append(row)})}else guideList.append(el('p','profile-xp-empty','As atividades pontuadas aparecerão aqui quando a liderança configurar as regras.'));
  guide.append(guideList);progress.append(guide);
  const stickerShelf=el('div','journey-sticker-shelf');stickerShelf.append(el('strong','','Sua coleção de figurinhas'));levels.forEach(item=>{const sticker=el('div','journey-sticker'+(totalPoints>=item.min?' unlocked':' locked'));sticker.append(el('span','',item.icon),el('small','',item.name));sticker.title=totalPoints>=item.min?'Conquistada':'Desbloqueie ao alcançar '+item.min+' XP';stickerShelf.append(sticker)});progress.append(stickerShelf);
  const libraryData=await youthCall('reading_library');renderReadingLibrary($('youth-profile-library-list'),libraryData.items||[]);updateYouthNotificationToggle();return
 }
 const key=name==='home'?'youth-daily-word':name==='word'?'youth-devotionals':name==='study'?'youth-studies':name==='videos'?'youth-videos-list':name==='verses'?'youth-verses-list':name==='library'?'youth-reading-library':name==='announcements'?'youth-announcements-list':'youth-contacts-list';
 const box=$(key);box.replaceChildren();
 if(name==='word')renderDevotionalDice(box);
 const arr=name==='home'?(data.contents||[]):name==='word'?(data.contents||[]):name==='study'?(data.contents||[]):name==='videos'?(data.contents||[]):name==='verses'?(data.contents||[]):name==='library'?(data.items||[]):name==='announcements'?(data.announcements||[]).filter(x=>!['rehearsal','event'].includes(x.communication_type)||!x.event_starts_at||new Date(x.event_starts_at)>new Date()):(data.contacts||[]);
 if(name==='library'){renderReadingLibrary(box,arr);return;}
 if(name==='home'){
  const [contacts,noticeData]=await Promise.all([youthCall('contacts'),youthCall('announcements')]);const [journeyData,communityData]=await Promise.all([youthCall('profile').catch(()=>({progress:{}})),youthCall('community').catch(()=>({}))]);updateYouthCommunityBadge(communityData);
  const journeyMount=$('youth-home-journey');if(journeyMount){journeyMount.replaceChildren();const progressData=journeyData.progress||{},points=Number(progressData.points||0);applyJourneySkin(points);const levels=[{name:'Semente',icon:'🌱',min:0},{name:'Broto',icon:'🌿',min:100},{name:'Raiz',icon:'🌳',min:250},{name:'Luz',icon:'✨',min:500},{name:'Chama',icon:'🔥',min:800},{name:'Farol',icon:'🏆',min:1200}],level=[...levels].reverse().find(x=>points>=x.min)||levels[0],nextLevel=levels[levels.indexOf(level)+1],percent=nextLevel?Math.min(100,Math.round((points-level.min)/(nextLevel.min-level.min)*100)):100;const journey=el('section','journey-level-card home-journey-level');journey.append(el('span','journey-level-icon',level.icon));const copy=el('div','journey-level-copy');copy.append(el('span','eyebrow','SUA JORNADA'),el('h3','',level.name),el('p','',nextLevel?(nextLevel.min-points)+' XP para '+nextLevel.name:'Você chegou ao nível máximo!'));journey.append(copy,el('strong','',points+' XP'));const track=el('div','journey-level-track'),fill=el('span');fill.style.width=percent+'%';track.append(fill);journey.append(track);const profileLink=btn('Ver meu perfil →',()=>youthSection('profile'),'home-profile-link');journey.append(profileLink);journeyMount.append(journey);const dailyDays=Number(progressData.daily_access_streak||0),streakCard=el('section','daily-streak-card'),streakIcon=el('span','daily-streak-icon','🔥'),streakCopy=el('div','daily-streak-copy');streakCopy.append(el('span','eyebrow','SEQUÊNCIA DIÁRIA'),el('strong','',dailyDays+' '+(dailyDays===1?'dia seguido':'dias seguidos')),el('p','',dailyDays>1?'Você está no ritmo! Volte amanhã para manter a chama acesa.':dailyDays===1?'Primeiro dia concluído. Amanhã tem mais!':'Entre no app todos os dias e comece sua sequência.'));streakCard.append(streakIcon,streakCopy,btn('Meu progresso →',()=>youthSection('profile'),'daily-streak-link'));const streakMount=$('youth-home-streak');if(streakMount){streakMount.replaceChildren(streakCard)}if(communityData.campaign){const ranking=el('section','panel youth-leaderboard-card home-leaderboard-card'),head=el('div','leaderboard-heading');head.append(el('span','eyebrow','DISPUTA SAUDÁVEL · 6 MESES'),el('h3','',communityData.campaign.name||'Ranking Soifortes'));const endDate=new Date(communityData.campaign.end_date+'T12:00:00'),daysLeft=Math.max(0,Math.ceil((endDate-new Date())/86400000));head.append(el('p','muted',daysLeft+' dias restantes para fechar o ciclo'));ranking.append(head);const list=el('div','youth-leaderboard-list');(communityData.leaderboard||[]).slice(0,5).forEach(person=>{const row=el('div','youth-leaderboard-row'),place=el('span','leaderboard-place',person.rank===1?'👑':person.rank===2?'🥈':person.rank===3?'🥉':String(person.rank).padStart(2,'0'));row.append(place,el('strong','',person.name),el('b','',person.points+' XP'));if(person.participant_id===state.youth?.id)row.classList.add('is-me');list.append(row)});if(!communityData.leaderboard?.length)list.append(el('p','empty-state','O ranking começa com suas próximas conquistas.'));if(communityData.my_rank&&!(communityData.leaderboard||[]).some(p=>p.participant_id===state.youth?.id))ranking.append(el('p','leaderboard-my-rank','Você está em '+communityData.my_rank.rank+'º lugar · '+communityData.my_rank.points+' XP'));ranking.append(list,el('small','muted','Cada participação conta. Continue avançando para subir no ranking!'));journeyMount.append(ranking)}}
  const communityPreview=$('youth-home-community-preview');if(communityPreview){communityPreview.replaceChildren();const recentPost=(communityData.posts||[]).slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))[0];if(recentPost){const previewCard=el('article','youth-home-community-post');const identity=el('div','youth-home-community-identity');identity.append(el('span','community-post-avatar',(recentPost.name||'J').trim().slice(0,1).toUpperCase()),el('div','',recentPost.name||'Participante'));previewCard.append(identity);if(recentPost.caption)previewCard.append(el('p','youth-home-community-caption',recentPost.caption));if(recentPost.image_url){const photo=el('img','youth-home-community-image');photo.src=recentPost.image_url;photo.alt='Foto compartilhada no mural';photo.loading='lazy';previewCard.append(photo)}const openFeed=btn('Ver publicação e participar →',()=>youthSection('community').catch(error=>alert(error.message)),'secondary small-button');previewCard.append(openFeed);communityPreview.append(previewCard)}else{const empty=el('div','youth-home-community-empty');empty.append(el('p','','O mural está esperando pela primeira partilha da semana.'),btn('Conhecer a comunidade →',()=>youthSection('community').catch(error=>alert(error.message)),'secondary small-button'));communityPreview.append(empty)}}
  const homeNotices=$('youth-home-announcements');homeNotices.replaceChildren();
  if(youthHomeCarouselTimer){window.clearInterval(youthHomeCarouselTimer);youthHomeCarouselTimer=null}
  const homeAcks=new Map((noticeData.acknowledgements||[]).map(a=>[a.announcement_id,a]));
  (noticeData.announcements||[]).forEach(item=>youthKnownNoticeIds.add(item.id));
  const notices=(noticeData.announcements||[]).filter(a=>(!['rehearsal','event'].includes(a.communication_type)||!a.event_starts_at||new Date(a.event_starts_at)>new Date())&&(!a.expires_at||new Date(a.expires_at)>new Date())).sort((a,b)=>({urgent:0,important:1,normal:2}[a.priority]??2)-({urgent:0,important:1,normal:2}[b.priority]??2)||new Date(b.created_at||0)-new Date(a.created_at||0));
  const unreadNotices=notices.filter(item=>!homeAcks.get(item.id)?.viewed_at);
  renderYouthNoticeFloat(notices,noticeData.acknowledgements||[]);
  const urgentUnread=unreadNotices.some(item=>item.priority==='urgent');
  if(unreadNotices.length){
   const hub=el('button','youth-notice-hub'+(urgentUnread?' is-urgent':''));hub.type='button';hub.dataset.unread=String(unreadNotices.length);
   const hubIcon=el('span','youth-notice-hub-icon',urgentUnread?'⚠':'🔔'),hubCopy=el('span','youth-notice-hub-copy');
   hubCopy.append(el('strong','',urgentUnread?'ATENÇÃO: AVISO IMPORTANTE':'VOCÊ TEM NOVIDADES!'),el('small','',unreadNotices.length+' comunicado'+(unreadNotices.length===1?' não lido':'s não lidos')+' esperando por você.'));
   const hubCount=el('b','youth-notice-hub-count',unreadNotices.length+' NOVO'+(unreadNotices.length===1?'':'S'));
   hub.append(hubIcon,hubCopy,hubCount);hub.addEventListener('click',()=>youthSection('announcements').catch(e=>alert(e.message)));homeNotices.append(hub);
  }
  if(!notices.length)homeNotices.append(el('p','empty-state','Nenhum aviso novo por enquanto. Quando a liderança publicar um comunicado, ele aparecerá aqui.'));
  else{
   const carousel=el('section','church-notice-carousel');carousel.setAttribute('aria-label','Destaques e avisos da igreja');
   const track=el('div','church-notice-track');track.setAttribute('aria-label','Role para o lado para ver outros avisos');
   let activeSlide=0,paused=false,resumeTimer=null;
   const slides=[];
   notices.forEach((notice,index)=>{
    const ack=homeAcks.get(notice.id)||{};notice.viewed_at=ack.viewed_at;notice.acknowledged_at=ack.acknowledged_at;notice.attendance_response=ack.attendance_response||null;
    const slide=el('article','church-notice-slide'+(!ack.viewed_at?' is-unread':'')+(notice.priority==='urgent'?' is-urgent':''));
    const visual=el('div','church-notice-visual'+(notice.media_url?' has-media':''));
    if(notice.media_url){
     if(notice.media_type==='video'){
      const video=el('video','church-notice-image');video.src=notice.media_url;video.muted=true;video.playsInline=true;video.preload='metadata';video.controls=true;visual.append(video);
      visual.append(el('span','church-notice-video-label','▶ VÍDEO'));
     }else{const photo=el('img','church-notice-image');photo.src=notice.media_url;photo.alt='Imagem do comunicado';photo.loading=index===0?'eager':'lazy';visual.append(photo)}
    }else visual.append(el('span','church-notice-art-mark','✦'));
    const shade=el('div','church-notice-shade');visual.append(shade);
    const content=el('div','church-notice-content'),meta=el('div','church-notice-meta');
    const priority=notice.priority==='urgent'?'URGENTE':notice.priority==='important'?'IMPORTANTE':'DA IGREJA';
    meta.append(el('span','church-notice-tag priority-'+(notice.priority||'normal'),priority));
    if(!ack.viewed_at)meta.append(el('span','church-notice-new','NOVO'));
    const title=el('h3','',notice.title||'Comunicado da igreja');content.append(meta,title);
    const summary=cleanContentText(notice.body||notice.description||'');if(summary)content.append(el('p','church-notice-summary',summary.length>170?summary.slice(0,167)+'…':summary));
    const date=notice.created_at?new Date(notice.created_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}):'';
    const footer=el('div','church-notice-footer');footer.append(el('small','',date),btn('Ver comunicado',()=>openAnnouncementDetails(notice),'church-notice-open'));
    slide.append(visual,content,footer);track.append(slide);slides.push(slide);
   });
   function showSlide(next){
    if(!slides.length)return;
    activeSlide=(next+slides.length)%slides.length;
    track.scrollTo({left:activeSlide*track.clientWidth,behavior:'smooth'});
   }
   function pauseBriefly(){
    paused=true;window.clearTimeout(resumeTimer);
    resumeTimer=window.setTimeout(()=>{paused=false},4500);
   }
   track.addEventListener('scroll',()=>{
    const width=track.clientWidth||1;
    activeSlide=Math.max(0,Math.min(slides.length-1,Math.round(track.scrollLeft/width)));
    pauseBriefly();
   },{passive:true});
   track.addEventListener('wheel',event=>{
    if(Math.abs(event.deltaY)>Math.abs(event.deltaX)&&track.scrollWidth>track.clientWidth){
     event.preventDefault();track.scrollLeft+=event.deltaY;
    }
   },{passive:false});
   carousel.append(track);
   carousel.addEventListener('mouseenter',()=>paused=true);carousel.addEventListener('mouseleave',()=>paused=false);
   carousel.addEventListener('focusin',()=>paused=true);carousel.addEventListener('focusout',e=>{if(!carousel.contains(e.relatedTarget))paused=false});
   carousel.addEventListener('pointerdown',pauseBriefly,{passive:true});
   if(notices.length>1&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    youthHomeCarouselTimer=window.setInterval(()=>{if(!paused&&!document.hidden)showSlide(activeSlide+1)},6500);
   }
   homeNotices.append(carousel);
  }
  const contactBox=$('youth-home-leader-contacts');contactBox.replaceChildren();(contacts.contacts||[]).slice(0,2).forEach(c=>{const row=el('div','home-leader-contact'),label=el('strong','',c.name),role=el('small','muted',c.role_label||'Liderança');row.append(label,role);if(c.whatsapp){let wa=c.whatsapp.replace(/\\D/g,'');if(wa.length===10||wa.length===11)wa='55'+wa;const link=el('a','whatsapp-contact-link','Conversar');link.href='https://wa.me/'+wa;link.target='_blank';link.rel='noopener';row.append(link)}contactBox.append(row)});if(!(contacts.contacts||[]).length)contactBox.textContent='Os contatos da liderança estarão disponíveis em breve.';
  const verse=data.daily_verse,verseBox=$('youth-daily-verse');verseBox.replaceChildren();if(verse){const quote=el('div','verse-text','“'+verse.summary+'”'),ref=el('div','verse-reference',verse.verse_reference),reflection=el('p','verse-reflection',verse.body||'');verseBox.append(quote,ref,reflection);if(verse.content_sources?.name)verseBox.append(el('small','verse-source','Fonte: '+verse.content_sources.name));if(verse.external_url){const link=el('a','verse-source-link','Abrir fonte do versículo');link.href=verse.external_url;link.target='_blank';link.rel='noopener noreferrer';verseBox.append(link)}}else verseBox.append(el('p','muted','O versículo do dia será publicado em breve.'));
  const word=arr[0];
  if(word){const title=el('h2','',word.title||'Palavra para hoje'),body=el('p','',cleanContentText(word.summary||word.body)||'Reserve alguns minutos para refletir e colocar essa palavra em prática.');box.append(title,body)}
  else box.textContent='Uma nova reflexão será publicada em breve. Enquanto isso, medite no versículo do dia.';
  const next=data.next_session, nextBox=$('youth-next-event');nextBox.replaceChildren();
  if(next){
   const card=el('article','next-event-feature'),visual=el('div','next-event-visual'),overlay=el('div','next-event-overlay');
   if(next.media_url){const img=el('img','next-event-image');img.src=next.media_url;img.alt='Imagem do próximo encontro';visual.append(img)}else{visual.classList.add('next-event-art');visual.append(el('span','next-event-art-symbol','✦'),el('span','next-event-art-label','JUNTOS EM COMUNHÃO'))}
   const date=new Date(next.starts_at),dateLabel=date.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}),timeLabel=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
   overlay.append(el('span','next-event-kicker','NOSSO PRÓXIMO ENCONTRO'),el('h2','',next.title||'Encontro da juventude'),el('p','next-event-date','▣  '+dateLabel+' · '+timeLabel));if(next.location)overlay.append(el('p','next-event-location','⌖  '+next.location));
   card.append(visual,overlay);card.classList.add('next-event-clickable');card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label','Ver detalhes do próximo encontro');
   const openNextEvent=()=>openNextEventDetails(next);
   card.addEventListener('click',openNextEvent);
   card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openNextEvent()}});
   nextBox.append(card);
  }else nextBox.append(el('p','muted','Nenhum encontro programado no momento.'));

  const journeyBox=$('youth-journey-card');if(journeyBox)journeyBox.hidden=true;
  return;
 }
 if(!arr.length){box.textContent='Nenhum conteúdo disponível por enquanto.';if(name==='announcements')await appendMovementFeed(box);return}
 arr.forEach(x=>{
  const card=el('article','panel youth-card'),h=el('h2','',x.title||x.name),previewText=name==='videos'?'':name==='announcements'?cleanContentText(x.body):['word','study','verses'].includes(name)?cleanContentText(x.summary):x.summary,p=el('p','content-description-preview',previewText||x.verse_reference||x.role_label||'');
  if(x.media_url){const m=x.media_type==='video'?el('video','announcement-media'):el('img','announcement-media');m.src=x.media_url;if(x.media_type==='video'){m.controls=true;m.preload='metadata'}else m.alt=x.title||'Imagem do aviso';const o=el('div','announcement-overlay');o.append(h);if(name!=='videos')o.append(p);card.classList.add('announcement-visual');card.append(m,o)}else{card.append(h);if(name!=='videos')card.append(p)}
  if(name==='videos'&&x.external_url){const embed=youtubeEmbedUrl(x.external_url);if(embed){const frame=el('iframe','content-video-frame');frame.src=embed+'?enablejsapi=1&origin='+encodeURIComponent(location.origin);frame.title=x.title||'Vídeo';frame.loading='lazy';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;card.append(frame);attachVideoProgress(frame,x,card)}}
  if(['word','study','verses'].includes(name)){
   const read=btn('Começar a leitura  →',()=>openSpiritualReader(x,name).catch(e=>alert(e.message)),'primary small-button');read.classList.add('spiritual-read-button');card.append(read);
   card.append(el('small','spiritual-read-hint',Math.max(1,Math.ceil(([x.summary,x.body].filter(Boolean).join(' ').trim().split(/\s+/).filter(Boolean).length)/220))+' min de leitura · Texto confortável e ajustável'));
  }else if(name==='videos'){
   const fullDescription=String(x.body||x.summary||'').trim(),description=el('div','video-description-below');
   if(fullDescription){
    if(fullDescription.length>190){const more=el('details','video-description-details'),summary=el('summary','','Ver mais'),full=el('div','video-description-expanded');full.append(el('p','content-full-text',fullDescription));more.append(summary,full);description.append(more)}
    else description.append(el('p','content-full-text',fullDescription));
   }
   if(x.external_url){const source=el('a','content-source-link','Abrir fonte original');source.href=x.external_url;source.target='_blank';source.rel='noopener noreferrer';description.append(source)}
   if(description.childNodes.length)card.append(description);
  }
  else if(x.external_url&&!(name==='videos'&&youtubeEmbedUrl(x.external_url))){const a=el('a','content-source-link','Abrir conteúdo');a.href=x.external_url;a.target='_blank';a.rel='noopener';card.append(a)}
  if(x.whatsapp){const a=el('a','whatsapp-contact-link','Conversar com '+(x.name||'a liderança')+' pelo WhatsApp');let wa=x.whatsapp.replace(/\D/g,'');if(wa.length===10||wa.length===11)wa='55'+wa;a.href='https://wa.me/'+wa;a.target='_blank';a.rel='noopener';card.append(a)}
  if(name==='announcements'){
   card.classList.add('announcement-full-width','announcement-priority-'+(['urgent','important'].includes(x.priority)?x.priority:'normal'));
   const ack=acknowledgementById.get(x.id)||null;
   if(ack){x.viewed_at=ack.viewed_at;x.acknowledged_at=ack.acknowledged_at;x.attendance_response=ack.attendance_response||null}
   const eventNotice=['event','rehearsal','study'].includes(x.communication_type)&&!!x.event_starts_at;
   let readStatus;
   if(eventNotice){
    const quick=el('div','announcement-quick-rsvp');
    const trigger=btn(x.attendance_response==='going'?'🙋 Presença confirmada':x.attendance_response==='not_going'?'🙅 Não vou':'🙋 Confirmar presença',()=>{menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden))},'secondary small-button');
    trigger.classList.add('announcement-rsvp-trigger');trigger.setAttribute('aria-expanded','false');
    const menu=el('div','announcement-rsvp-menu');menu.hidden=true;
    const quickGoing=btn('🙋 Eu vou',()=>quickSave('going'),'secondary small-button'),quickNo=btn('🙅 Não vou',()=>quickSave('not_going'),'secondary small-button');
    const paintQuick=()=>{quickGoing.classList.toggle('is-selected',x.attendance_response==='going');quickNo.classList.toggle('is-selected',x.attendance_response==='not_going');trigger.textContent=x.attendance_response==='going'?'🙋 Presença confirmada':x.attendance_response==='not_going'?'🙅 Não vou':'🙋 Confirmar presença';if(readStatus){readStatus.textContent=x.attendance_response==='going'?'🙋 Você confirmou que vai':x.attendance_response==='not_going'?'🙅 Você avisou que não vai':'⏳ Ainda não respondeu';readStatus.classList.toggle('is-acknowledged',!!x.attendance_response);readStatus.classList.toggle('is-not-going',x.attendance_response==='not_going')}};
    async function quickSave(response){
     quickGoing.disabled=true;quickNo.disabled=true;
     try{const result=await youthCall('respond_announcement',{announcement_id:x.id,response});x.attendance_response=result.response||response;menu.hidden=true;trigger.setAttribute('aria-expanded','false');paintQuick()}
     catch(e){alert('Não foi possível registrar sua resposta: '+e.message)}
     finally{quickGoing.disabled=false;quickNo.disabled=false}
    }
    menu.append(quickGoing,quickNo);quick.append(trigger,menu);
    const overlay=card.querySelector('.announcement-overlay');(overlay||card).append(quick);paintQuick();
   }
   readStatus=el('small','announcement-read-status',eventNotice?(ack?.attendance_response==='going'?'🙋 Você confirmou que vai':ack?.attendance_response==='not_going'?'🙅 Você avisou que não vai':'⏳ Ainda não respondeu'):(ack?.acknowledged_at?'✓ Você confirmou':ack?.viewed_at?'Visualizado':'Ainda não visualizado'));
   if(ack?.acknowledged_at)readStatus.classList.add('is-acknowledged');if(ack?.attendance_response==='not_going')readStatus.classList.add('is-not-going');
   card.append(readStatus);
   const share=btn('↗ Compartilhar',()=>shareAnnouncement(x),'secondary small-button');share.classList.add('announcement-share-button');card.append(share);
   card.classList.add('announcement-clickable');card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label','Abrir comunicação: '+(x.title||'comunicação'));
   card.addEventListener('click',e=>{if(e.target.closest('video,button,a,details,summary'))return;openAnnouncementDetails(x,readStatus)});
   card.addEventListener('keydown',e=>{if(e.target.closest('button,a,video,details,summary'))return;if(e.key==='Enter'||e.key===' '){e.preventDefault();openAnnouncementDetails(x,readStatus)}});
  }
  box.append(card);
 });
 if(name==='announcements')await appendMovementFeed(box);
}
document.querySelectorAll('[data-youth]').forEach(b=>b.addEventListener('click',()=>{const more=b.closest('.youth-more-nav');if(more)more.open=false;youthSection(b.dataset.youth).catch(e=>alert(e.message))}));
 function updateYouthNotificationToggle(){
  const b=$('youth-notifications-toggle'),on=state.pushRegistered===true;
  if(b){
   b.hidden=!on;
   b.textContent='♧';
   b.classList.toggle('is-off',false);
   b.classList.toggle('is-on',on);
   b.setAttribute('aria-label','Avisos ativados. Toque para desativar');
   b.setAttribute('title','Avisos ativados');
   b.setAttribute('aria-pressed',String(on));
  }
  const intro=$('youth-notification-onboarding');if(intro)intro.hidden=on;
 }
 function urlBase64ToUint8Array(value){
  const padding='='.repeat((4-value.length%4)%4),base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/'),raw=atob(base64);
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
 }
 async function syncYouthPushState(){
  state.pushRegistered=false;state.pushEndpoint=null;
  try{
   if('serviceWorker'in navigator&&'PushManager'in window){
    const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    const subscription=await registration.pushManager.getSubscription();
    if(subscription&&(!('Notification'in window)||Notification.permission==='granted')){
     let status=await youthCall('push_subscription_status',{endpoint:subscription.endpoint});
     if(status.registered!==true){
      // Reconcile an existing browser subscription with the server instead of
      // showing notifications as disabled when only the database record is stale.
      const saved=await youthCall('save_push_subscription',{subscription:subscription.toJSON()});
      if(saved.registered){
       const profile=await youthCall('update_profile',{notifications_enabled:true});
       state.youthProfile=profile.profile||state.youthProfile;
       status=await youthCall('push_subscription_status',{endpoint:subscription.endpoint});
      }
     }
     state.pushRegistered=status.registered===true;
     if(state.pushRegistered)state.pushEndpoint=subscription.endpoint;
    }
   }
  }catch(e){console.warn('Não foi possível sincronizar a inscrição de notificações',e)}
  updateYouthNotificationToggle();
 }
 async function toggleYouthNotifications(){
  const currentlyOn=state.pushRegistered===true;
  if(currentlyOn){
   try{if('serviceWorker'in navigator){const registration=await navigator.serviceWorker.ready,subscription=await registration.pushManager.getSubscription();if(subscription)await subscription.unsubscribe()}}catch(e){console.warn('Inscrição local não pôde ser removida; os avisos serão desativados no servidor.',e)}
   const result=await youthCall('disable_push_notifications');
   state.youthProfile={...state.youthProfile,...result.profile,notifications_enabled:false};state.pushRegistered=false;state.pushEndpoint=null;updateYouthNotificationToggle();return;
  }
  if(!('Notification'in window)||!('serviceWorker'in navigator)||!('PushManager'in window))throw new Error('Este navegador não oferece suporte a notificações push. Use Chrome, Edge ou Safari atualizado.');
  const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('A permissão de notificações não foi concedida no navegador.');
  const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;
  const {data,error}=await db.functions.invoke('daily-content-push',{body:{action:'public_key'}});if(error)throw error;if(!data?.success||!data.public_key)throw new Error(data?.error||'Não foi possível preparar as notificações.');
  let subscription=await registration.pushManager.getSubscription();
  if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(data.public_key)});
  const saved=await youthCall('save_push_subscription',{subscription:subscription.toJSON()});
  if(!saved.registered)throw new Error('O dispositivo não foi registrado.');
  const profile=await youthCall('update_profile',{notifications_enabled:true});state.youthProfile=profile.profile;state.pushRegistered=true;state.pushEndpoint=subscription.endpoint;updateYouthNotificationToggle();
 }
 $('youth-notifications-toggle').addEventListener('click',()=>toggleYouthNotifications().catch(e=>alert(e.message)));
 $('youth-enable-notifications').addEventListener('click',()=>toggleYouthNotifications().catch(e=>alert(e.message)));
 $('youth-profile-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button[type="submit"]');b.disabled=true;try{const d=await youthCall('update_profile',{birth_date:$('youth-birth-date').value||null});state.youthProfile=d.profile;msg('youth-profile-message','Perfil atualizado.');updateYouthNotificationToggle()}catch(x){msg('youth-profile-message',x.message)}finally{b.disabled=false}});
$('youth-logout').addEventListener('click',async()=>{if(state.adminParticipantMode){const noticeFloat=document.getElementById('youth-notice-float');if(noticeFloat)noticeFloat.remove();state.adminParticipantMode=false;state.youthToken=null;state.youth=null;state.youthProfile=null;$('youth-notifications-toggle').hidden=true;$('youth-view').hidden=true;$('dashboard-view').hidden=false;$('admin-floating-nav').hidden=false;await showSection('overview');return}try{if(state.youthToken)await db.functions.invoke('participant-portal',{body:{session_token:state.youthToken,action:'logout'}})}finally{if(youthNoticeMonitorTimer)window.clearInterval(youthNoticeMonitorTimer);youthNoticeMonitorTimer=null;youthKnownNoticeIds.clear();const liveToast=document.getElementById('youth-live-notice-toast');if(liveToast)liveToast.remove();const noticeFloat=document.getElementById('youth-notice-float');if(noticeFloat)noticeFloat.remove();state.youthToken=null;state.youth=null;sessionStorage.removeItem('ipr_youth_token');sessionStorage.removeItem('ipr_youth_profile');state.youthProfile=null;$('youth-notifications-toggle').hidden=true;$('youth-view').hidden=true;$('login-view').hidden=false}});
const {data:{session}}=await db.auth.getSession();if(session?.user){try{await showAdmin(session.user)}catch(e){msg('login-message',e.message)}}else{const savedToken=sessionStorage.getItem('ipr_youth_token'),savedProfile=sessionStorage.getItem('ipr_youth_profile');if(savedToken&&savedProfile){try{state.youthToken=savedToken;state.youth=JSON.parse(savedProfile);await youthCall('home');await showYouth()}catch{state.youthToken=null;state.youth=null;sessionStorage.removeItem('ipr_youth_token');sessionStorage.removeItem('ipr_youth_profile')}}}

let deferredInstallPrompt=null;
const installButton=$('install-app-button');
const appIsStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(installButton){
 installButton.hidden=true;
 if(appIsStandalone())installButton.hidden=true;
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  if(appIsStandalone())return;
  deferredInstallPrompt=event;
  installButton.hidden=false;
  installButton.textContent='＋ Instalar app';
 });
 window.addEventListener('appinstalled',()=>{
  deferredInstallPrompt=null;
  installButton.hidden=true;
 });
 installButton.addEventListener('click',async()=>{
  if(appIsStandalone()){installButton.hidden=true;return}
  if(!deferredInstallPrompt)return;
  const promptEvent=deferredInstallPrompt;deferredInstallPrompt=null;
  try{
   await promptEvent.prompt();
   const choice=await promptEvent.userChoice;
   if(choice?.outcome==='accepted')installButton.hidden=true;
  }catch(error){console.warn('Não foi possível abrir a instalação',error)}
 });
}

if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
