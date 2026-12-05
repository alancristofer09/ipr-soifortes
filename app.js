import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase = createClient('https://qztqcjgpczxpypfjvkfc.supabase.co', 'sb_publishable_Y8kxfB_b9_X5-D5IOmLG7w_aobU_-J3');
const $ = (id) => document.getElementById(id);
const loginView = $('login-view');
const dashboardView = $('dashboard-view');
const message = $('login-message');
async function showDashboard(user) {
  const { data: staff, error } = await supabase.from('staff_members').select('role,active').eq('user_id',user.id).maybeSingle();
  if (error || !staff || !staff.active) {
    await supabase.auth.signOut();
    throw new Error('Este usuário ainda não tem acesso autorizado à liderança. Peça ao administrador para liberar o acesso.');
  }
  loginView.hidden = true;
  dashboardView.hidden = false;
  await showSection('overview');
  $('staff-name').textContent = user.user_metadata?.display_name || user.email?.split('@')[0] || 'liderança';
  await loadDashboard();
}
async function countRows(table, filters) {
  let query = supabase.from(table).select('id',{count:'exact',head:true});
  if(filters) query = filters(query);
  const {count,error}=await query;
  if(error) throw error;
  return count ?? 0;
}
async function loadDashboard() {
  try {
    const [participants,groups,sessions] = await Promise.all([
      countRows('participants',q=>q.eq('active',true)),
      countRows('groups',q=>q.eq('active',true)),
      countRows('study_sessions',q=>q.eq('status','scheduled').gte('starts_at',new Date().toISOString()))
    ]);
    $('count-participants').textContent=participants;
    $('count-groups').textContent=groups;
    $('count-sessions').textContent=sessions;
    const {data,error}=await supabase.from('announcements').select('id,title,body,priority,created_at').order('created_at',{ascending:false}).limit(5);
    if(error) throw error;
    const list=$('announcements-list');
    if(!data?.length){list.textContent='Nenhum aviso publicado por enquanto.';return;}
    list.innerHTML=data.map(a=>'<article class="announcement"><strong></strong><p></p><small></small></article>').join('');
    [...list.children].forEach((el,i)=>{el.children[0].textContent=data[i].title;el.children[1].textContent=data[i].body;el.children[2].textContent=(data[i].priority==='urgent'?'URGENTE':data[i].priority==='important'?'IMPORTANTE':'AVISO')+' • '+new Date(data[i].created_at).toLocaleDateString('pt-BR')});
  } catch(e) {
    $('announcements-list').textContent='Não foi possível carregar os dados: '+e.message;
  }
}
const escapeText = (value) => String(value ?? '');
let currentAttendanceSession = null;
let attendanceParticipants = [];
async function loadGroups() {
  const {data,error}=await supabase.from('groups').select('id,name,description,active').eq('active',true).order('name');
  if(error) throw error;
  const select=$('participant-group');
  select.replaceChildren(new Option('Sem grupo por enquanto',''));
  data.forEach(g=>select.add(new Option(g.name,g.id)));
  const list=$('groups-list'); list.replaceChildren();
  if(!data.length){list.textContent='Nenhum grupo cadastrado ainda.';return;}
  data.forEach(g=>{
    const card=document.createElement('article');card.className='management-item';
    const info=document.createElement('div');const name=document.createElement('strong');name.textContent=g.name;
    const desc=document.createElement('p');desc.textContent=g.description||'Sem descrição';
    info.append(name,desc);const button=document.createElement('button');button.className='secondary small-button';button.type='button';button.textContent='Desativar';
    button.addEventListener('click',async()=>{if(!confirm('Desativar o grupo '+g.name+'?'))return;const {error}=await supabase.from('groups').update({active:false}).eq('id',g.id);if(error){alert(error.message);return;}await loadGroups();});
    card.append(info,button);list.append(card);
  });
}
async function loadParticipants() {
  const {data,error}=await supabase.from('participants').select('id,display_name,guardian_name,guardian_contact,active,created_at').eq('active',true).order('display_name').limit(300);
  if(error) throw error;
  const list=$('participants-list');list.replaceChildren();
  if(!data.length){list.textContent='Nenhum participante cadastrado ainda.';return;}
  const {data:links,error:linkError}=await supabase.from('participant_groups').select('participant_id,group_id');
  if(linkError) throw linkError;
  const {data:groups,error:groupError}=await supabase.from('groups').select('id,name').eq('active',true);
  if(groupError) throw groupError;
  const groupNames=new Map(groups.map(g=>[g.id,g.name]));
  data.forEach(p=>{
    const card=document.createElement('article');card.className='management-item';
    const info=document.createElement('div');const name=document.createElement('strong');name.textContent=p.display_name;
    const groupIds=links.filter(x=>x.participant_id===p.id).map(x=>groupNames.get(x.group_id)).filter(Boolean);
    const detail=document.createElement('p');detail.textContent=groupIds.length?groupIds.join(', '):'Sem grupo vinculado';
    info.append(name,detail);const button=document.createElement('button');button.className='secondary small-button';button.type='button';button.textContent='Desativar';
    button.addEventListener('click',async()=>{if(!confirm('Desativar '+p.display_name+'?'))return;const {error}=await supabase.from('participants').update({active:false}).eq('id',p.id);if(error){alert(error.message);return;}await loadParticipants();});
    card.append(info,button);list.append(card);
  });
}
async function showSection(name) {
  ['overview','participants','groups','sessions'].forEach(key=>{const section=$(key+'-section');if(section)section.hidden=key!==name;});
  
async function loadSessions(){
  const list=$('sessions-list'), seriesList=$('series-list');
  list.textContent='Carregando encontros…';seriesList.textContent='Carregando repetições…';
  const {data:groups,error:ge}=await supabase.from('groups').select('id,name').eq('active',true).order('name');
  if(ge)throw ge;
  const select=$('session-group');select.replaceChildren(new Option('Selecione um grupo',''));
  groups.forEach(g=>select.add(new Option(g.name,g.id)));
  const {data:sessions,error}=await supabase.from('study_sessions').select('id,title,description,starts_at,status,group_id,series_id,location').gte('starts_at',new Date(Date.now()-86400000*30).toISOString()).order('starts_at',{ascending:true}).limit(100);
  if(error)throw error;
  list.replaceChildren();
  if(!sessions.length)list.textContent='Nenhum encontro na agenda ainda.';
  sessions.forEach(s=>{
    const card=document.createElement('article');card.className='management-item session-management-item';
    const info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('p');
    title.textContent=s.title;meta.textContent=new Date(s.starts_at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})+' · '+(groups.find(g=>g.id===s.group_id)?.name||'Grupo')+(s.series_id?' · Recorrente':'');
    info.append(title,meta);
    const actions=document.createElement('div');actions.className='session-actions';
    const call=document.createElement('button');call.className='primary small-button';call.type='button';call.textContent='Fazer chamada';call.addEventListener('click',()=>openAttendance(s).catch(e=>alert(e.message)));
    const cancel=document.createElement('button');cancel.className='secondary small-button';cancel.type='button';cancel.textContent='Cancelar';cancel.disabled=s.status!=='scheduled';cancel.addEventListener('click',async()=>{if(!confirm('Cancelar este encontro? Os registros de presença já feitos serão preservados.'))return;const {error}=await supabase.from('study_sessions').update({status:'cancelled'}).eq('id',s.id);if(error){alert(error.message);return;}await loadSessions();});
    actions.append(call,cancel);card.append(info,actions);list.append(card);
  });
  const {data:series,error:se}=await supabase.from('study_session_series').select('id,title,description,start_date,end_date,interval_days,active,group_id').eq('active',true).order('created_at',{ascending:false});
  if(se)throw se;
  seriesList.replaceChildren();
  if(!series.length)seriesList.textContent='Nenhuma repetição ativa.';
  series.forEach(s=>{
    const card=document.createElement('article');card.className='management-item';
    const info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('p');
    title.textContent=s.title;meta.textContent=(s.interval_days===14?'A cada 2 semanas':'Toda semana')+' · '+(groups.find(g=>g.id===s.group_id)?.name||'Grupo')+' · Desde '+new Date(s.start_date+'T12:00:00').toLocaleDateString('pt-BR');
    info.append(title,meta);const stop=document.createElement('button');stop.className='secondary small-button';stop.type='button';stop.textContent='Parar repetição';
    stop.addEventListener('click',async()=>{if(!confirm('Parar esta repetição? Os encontros anteriores e suas chamadas serão mantidos.'))return;const {data,error}=await supabase.rpc('stop_recurring_study_session',{p_series_id:s.id});if(error){alert(error.message);return;}await loadSessions();alert('Repetição encerrada. '+Number(data||0)+' encontro(s) futuro(s) cancelado(s).');});
    card.append(info,stop);seriesList.append(card);
  });
}
async function openAttendance(session){
  currentAttendanceSession=session;$('attendance-panel').hidden=false;
  $('attendance-title').textContent='Chamada: '+session.title;
  $('attendance-meta').textContent=new Date(session.starts_at).toLocaleString('pt-BR',{dateStyle:'full',timeStyle:'short'});
  $('attendance-list').textContent='Carregando participantes…';
  const [{data:participants,error:pe},{data:records,error:re},{data:links,error:le}] = await Promise.all([
    supabase.from('participants').select('id,display_name').eq('active',true).order('display_name'),
    supabase.from('attendance_records').select('participant_id,status').eq('session_id',session.id),
    supabase.from('participant_groups').select('participant_id,group_id')
  ]);
  if(pe)throw pe;if(re)throw re;if(le)throw le;
  const memberIds=new Set(links.filter(x=>x.group_id===session.group_id).map(x=>x.participant_id));
  attendanceParticipants=participants.filter(p=>memberIds.has(p.id));
  const previous=new Map(records.map(x=>[x.participant_id,x.status]));
  const list=$('attendance-list');list.replaceChildren();
  if(!attendanceParticipants.length){list.textContent='Não há participantes ativos vinculados a este grupo. Cadastre ou vincule os jovens primeiro.';return;}
  attendanceParticipants.forEach(p=>{
    const row=document.createElement('div');row.className='attendance-row';
    const name=document.createElement('strong');name.textContent=p.display_name;
    const select=document.createElement('select');select.dataset.participantId=p.id;
    [['present','Presente'],['absent','Ausente'],['justified','Falta justificada']].forEach(([v,l])=>select.add(new Option(l,v)));
    select.value=previous.get(p.id)||'present';
    row.append(name,select);list.append(row);
  });
  updateAttendanceSummary();
  list.querySelectorAll('select').forEach(s=>s.addEventListener('change',updateAttendanceSummary));
  $('attendance-message').textContent='';
  $('attendance-panel').scrollIntoView({behavior:'smooth',block:'start'});
}
function updateAttendanceSummary(){
 const counts={present:0,absent:0,justified:0};
 document.querySelectorAll('#attendance-list select').forEach(s=>counts[s.value]++);
 $('attendance-summary').textContent='Presentes: '+counts.present+' · Ausentes: '+counts.absent+' · Justificadas: '+counts.justified;
}
async function saveAttendance(){
 if(!currentAttendanceSession)return;
 const button=$('save-attendance');button.disabled=true;button.textContent='Salvando…';
 try{
  const {data:{user},error:ue}=await supabase.auth.getUser();if(ue||!user)throw ue||new Error('Sessão expirada.');
  const rows=[...document.querySelectorAll('#attendance-list select')].map(s=>({session_id:currentAttendanceSession.id,participant_id:s.dataset.participantId,status:s.value,recorded_by:user.id}));
  if(!rows.length)throw new Error('Não há participantes para registrar.');
  const {error}=await supabase.from('attendance_records').upsert(rows,{onConflict:'session_id,participant_id'});if(error)throw error;
  $('attendance-message').textContent='Chamada salva com sucesso.';await loadAttendanceHistory();
 }catch(e){$('attendance-message').textContent=e.message;}
 finally{button.disabled=false;button.textContent='Salvar chamada';}
}
async function loadAttendanceHistory(){
 const box=$('attendance-history-list');box.textContent='Carregando histórico…';
 const {data:rows,error}=await supabase.from('attendance_records').select('participant_id,status,session_id,recorded_at,participants(display_name),study_sessions(title,starts_at)').order('recorded_at',{ascending:false}).limit(500);
 if(error)throw error;
 const stats=new Map();
 rows.forEach(r=>{const id=r.participant_id;if(!stats.has(id))stats.set(id,{name:r.participants?.display_name||'Participante',present:0,absent:0,justified:0,total:0});const s=stats.get(id);s.total++;if(r.status==='present')s.present++;else if(r.status==='absent')s.absent++;else if(r.status==='justified')s.justified++;});
 box.replaceChildren();
 if(!stats.size){box.textContent='As chamadas registradas aparecerão aqui.';return;}
 [...stats.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).forEach(s=>{const row=document.createElement('article');row.className='management-item';const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('p');name.textContent=s.name;meta.textContent='Presenças: '+s.present+' · Ausências: '+s.absent+' · Justificadas: '+s.justified+' · Registros: '+s.total;info.append(name,meta);row.append(info);box.append(row);});
}
$('session-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;
 try{
  const title=$('session-title').value.trim(),groupId=$('session-group').value,date=$('session-date').value,time=$('session-time').value,description=$('session-description').value.trim(),interval=Number($('session-repeat').value);
  if(!groupId||!date||!time||title.length<2)throw new Error('Preencha título, grupo, data e horário.');
  const {data:{user}}=await supabase.auth.getUser();
  if(interval){const {error}=await supabase.from('study_session_series').insert({group_id:groupId,title,description:description||null,start_date:date,start_time:time,interval_days:interval,active:true,created_by:user.id});if(error)throw error;
   const {data:created,error:genError}=await supabase.rpc('generate_recurring_study_sessions',{p_horizon_days:365});if(genError)throw genError;
   $('session-message').textContent='Repetição criada. '+Number(created||0)+' encontro(s) foram gerados para o próximo ano.';
  }else{const startsAt=new Date(date+'T'+time+':00').toISOString();const {error}=await supabase.from('study_sessions').insert({group_id:groupId,title,description:description||null,starts_at:startsAt,status:'scheduled',created_by:user.id});if(error)throw error;$('session-message').textContent='Encontro cadastrado.';}
  e.currentTarget.reset();$('session-time').value='19:30';await loadSessions();await loadDashboard();
 }catch(err){$('session-message').textContent=err.message;}
 finally{btn.disabled=false;}
});
$('refresh-sessions').addEventListener('click',()=>loadSessions().catch(e=>alert(e.message)));
$('close-attendance').addEventListener('click',()=>{$('attendance-panel').hidden=true;currentAttendanceSession=null;});
$('save-attendance').addEventListener('click',saveAttendance);
$('refresh-attendance-history').addEventListener('click',()=>loadAttendanceHistory().catch(e=>alert(e.message)));

document.querySelectorAll('.nav-tab').forEach(tab=>tab.classList.toggle('active',tab.dataset.view===name));
  if(name==='participants'){await loadGroups();await loadParticipants();}
  if(name==='groups')await loadGroups();
  if(name==='sessions'){await loadGroups();await loadSessions();await loadAttendanceHistory();}
}
document.querySelectorAll('.nav-tab').forEach(tab=>tab.addEventListener('click',()=>showSection(tab.dataset.view).catch(e=>alert(e.message))));
$('participant-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;
  $('participant-message').textContent='';
  try{
    const {data,error}=await supabase.from('participants').insert({display_name:$('participant-name').value.trim(),guardian_name:$('participant-guardian').value.trim()||null,guardian_contact:$('participant-contact').value.trim()||null}).select('id').single();
    if(error)throw error;
    const groupId=$('participant-group').value;
    if(groupId){const {error:groupError}=await supabase.from('participant_groups').insert({participant_id:data.id,group_id:groupId});if(groupError)throw groupError;}
    e.currentTarget.reset();$('participant-message').textContent='Participante cadastrado.';await loadParticipants();await loadDashboard();
  }catch(err){$('participant-message').textContent=err.message;}
  finally{btn.disabled=false;}
});
$('group-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;$('group-message').textContent='';
  try{const {error}=await supabase.from('groups').insert({name:$('group-name').value.trim(),description:$('group-description').value.trim()||null});if(error)throw error;e.currentTarget.reset();$('group-message').textContent='Grupo criado.';await loadGroups();await loadDashboard();}
  catch(err){$('group-message').textContent=err.message;}finally{btn.disabled=false;}
});
$('refresh-participants').addEventListener('click',()=>loadParticipants().catch(e=>alert(e.message)));
$('refresh-groups').addEventListener('click',()=>loadGroups().catch(e=>alert(e.message)));
$('login-form').addEventListener('submit',async e=>{
  e.preventDefault(); const button=e.currentTarget.querySelector('button');button.disabled=true;button.textContent='Entrando…';message.textContent='';
  try {
    const {data,error}=await supabase.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
    if(error) throw error;
    await showDashboard(data.user);
  } catch(err) {message.textContent=err.message||'Não foi possível entrar.';}
  finally {button.disabled=false;button.innerHTML='Entrar <span>→</span>';}
});
$('logout').addEventListener('click',async()=>{await supabase.auth.signOut();dashboardView.hidden=true;loginView.hidden=false;});
const {data:{session}}=await supabase.auth.getSession();
if(session?.user){try{await showDashboard(session.user)}catch(e){message.textContent=e.message;}}
if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(registration=>registration.update()).catch(()=>{});}
