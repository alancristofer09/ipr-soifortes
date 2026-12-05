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
  ['overview','participants','groups'].forEach(key=>{const section=$(key+'-section');if(section)section.hidden=key!==name;});
  document.querySelectorAll('.nav-tab').forEach(tab=>tab.classList.toggle('active',tab.dataset.view===name));
  if(name==='participants'){await loadGroups();await loadParticipants();}
  if(name==='groups')await loadGroups();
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
