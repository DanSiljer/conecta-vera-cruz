const fail=(status,message)=>Object.assign(Error(message),{status});
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function validateOnePlan(p){
 const str=(v,n=160)=>typeof v==='string'&&v.length>0&&v.length<=n;
 if(!p||typeof p!=='object'||Array.isArray(p)||!Array.isArray(p.times)||![4,5,6].includes(p.times.length))throw fail(400,'Confira os horários do turno.');
 if(!p.times.every((h,i)=>Array.isArray(h)&&h.length===2&&h.every(v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v))&&h[0]<h[1]&&(!i||h[0]>=p.times[i-1][1])))throw fail(400,'Confira os horários do turno.');
 for(const [key,max]of [['teachers',300],['classes',100],['loads',3000],['subjects',300]])if(!Array.isArray(p[key])||p[key].length>max)throw fail(400,'Confira os cadastros antes de salvar.');
 const unique=a=>new Set(a.map(x=>x.id)).size===a.length;
 if(!unique(p.teachers)||!unique(p.classes)||!unique(p.loads))throw fail(400,'Há cadastros repetidos.');
 if(!p.subjects.every(s=>str(s,100))||!p.teachers.every(t=>str(t.id)&&str(t.name)&&Array.isArray(t.subjects)&&t.subjects.length<=100&&t.subjects.every(s=>str(s,100))&&Array.isArray(t.avail)&&t.avail.length===p.times.length*5&&t.avail.every(b=>typeof b==='boolean'))||!p.classes.every(c=>str(c.id)&&str(c.name,100)))throw fail(400,'Confira os dados dos professores e das turmas.');
 const teachers=new Map(p.teachers.map(t=>[t.id,t])),classes=new Set(p.classes.map(c=>c.id));
 if(!p.loads.every(l=>str(l.id)&&classes.has(l.classId)&&str(l.subject,100)&&Number.isInteger(l.count)&&l.count>0&&l.count<=p.times.length*5&&(l.teacher===''||teachers.get(l.teacher)?.subjects.includes(l.subject))))throw fail(400,'Confira os professores e a quantidade de aulas de cada disciplina.');
 if(p.schedule!==null){
  if(!Array.isArray(p.schedule)||p.schedule.length>100*p.times.length*5)throw fail(400,'Gere novamente a grade antes de salvar.');
  const usedT=new Set(),usedC=new Set(),counts=new Map(),loads=new Map(p.loads.map(l=>[l.id,l]));
  for(const s of p.schedule){const l=loads.get(s.id),tk=s.teacher+':'+s.slot,ck=s.classId+':'+s.slot;if(!l||l.teacher!==s.teacher||l.classId!==s.classId||l.subject!==s.subject||!Number.isInteger(s.slot)||s.slot<0||s.slot>=p.times.length*5||!teachers.get(s.teacher)?.avail[s.slot]||usedT.has(tk)||usedC.has(ck))throw fail(400,'A grade contém um conflito. Confira os cadastros e gere novamente.');usedT.add(tk);usedC.add(ck);counts.set(s.id,(counts.get(s.id)||0)+1)}
  if(p.loads.some(l=>counts.get(l.id)!==l.count))throw fail(400,'A grade está incompleta. Gere novamente o horário.');
 }
 return {teachers:p.teachers.map(({id,name,subjects,avail})=>({id,name,subjects,avail})),classes:p.classes.map(({id,name})=>({id,name})),loads:p.loads.map(({id,classId,teacher,subject,count})=>({id,classId,teacher,subject,count})),subjects:p.subjects,times:p.times,schedule:p.schedule?.map(({id,classId,teacher,subject,count,slot})=>({id,classId,teacher,subject,count,slot}))??null,scheduleVersion:2,availabilityReview:p.availabilityReview===true};
}
const validKeys=new Set(['manha','tarde','noite'].flatMap(s=>['fundamental1','fundamental2','eja'].map(l=>s+':'+l)));
const defaultKey='manha:fundamental2';
function onlyContext(p){const {otherPlans,contextKey,...single}=p;return single}
export function validatePlan(input){
 if(!input||typeof input!='object'||Array.isArray(input))throw fail(400,'Confira os dados da grade.');
 const key=input?.contextKey||defaultKey;if(!validKeys.has(key))throw fail(400,'Escolha uma etapa de ensino e um turno válidos.');
 const others=input.otherPlans||{};if(typeof others!=='object'||Array.isArray(others)||Object.keys(others).length>8)throw fail(400,'Confira as grades cadastradas.');
 const plans={};for(const [k,p]of [[key,input],...Object.entries(others)]){if(!validKeys.has(k)||(k===key&&p!==input))throw fail(400,'Há uma grade repetida ou inválida.');const [shift,level]=k.split(':');plans[k]={...validateOnePlan(p),shift,level,scheduleVersion:3}}
 const bookings=new Map();const normalize=name=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
 for(const [context,p]of Object.entries(plans)){const teachers=new Map(p.teachers.map(t=>[t.id,t]));for(const lesson of p.schedule||[]){const t=teachers.get(lesson.teacher),day=Math.floor(lesson.slot/p.times.length),time=p.times[lesson.slot%p.times.length];for(const person of ['id:'+t.id,'name:'+normalize(t.name)]){const records=bookings.get(person)||[];if(records.some(b=>b.context!==context&&b.day===day&&b.time[0]<time[1]&&time[0]<b.time[1]))throw fail(422,'O professor '+t.name+' já tem aula em outra grade neste horário. Confira os turnos e gere o horário novamente.');records.push({context,day,time});bookings.set(person,records)}}}
 const current=plans[key];delete plans[key];return {...current,contextKey:key,otherPlans:plans,scheduleVersion:3};
}
export async function scheduleAPI(request,env,verifyUser){
 try{
  const url=new URL(request.url);
  if(url.pathname!=='/api/horarios/plano')throw fail(404,'Página não encontrada.');
  if(!['GET','PUT'].includes(request.method))throw fail(405,'Operação indisponível.');
  if(request.headers.has('origin')&&request.headers.get('origin')!==url.origin)throw fail(403,'Acesso não autorizado.');
  const authorization=request.headers.get('authorization'),uid=await verifyUser(authorization);
  const check=await fetch('https://firestore.googleapis.com/v1/projects/conecta-vera-cruz/databases/(default)/documents/direcaoUsuarios/'+encodeURIComponent(uid),{headers:{Authorization:authorization}});
  if([401,403,404].includes(check.status))throw fail(403,'Entre com uma conta autorizada pela direção.');
  if(!check.ok)throw fail(503,'Não foi possível confirmar seu acesso. Tente novamente.');
  if((await check.json()).fields?.ativo?.booleanValue!==true)throw fail(403,'Esta conta não tem acesso à grade da escola.');
  let body;
  if(request.method==='PUT'){
   if(request.headers.get('origin')!==url.origin||!request.headers.get('content-type')?.startsWith('application/json'))throw fail(403,'Pedido inválido.');
   const reader=request.body?.getReader();if(!reader)throw fail(400,'Nenhuma informação recebida.');let size=0,chunks=[];
   for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>2000000){await reader.cancel();throw fail(413,'O planejamento excede o tamanho permitido.');}chunks.push(r.value)}
   const bytes=new Uint8Array(size);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.length}let input;try{input=JSON.parse(new TextDecoder().decode(bytes))}catch{throw fail(400,'Não foi possível ler os dados enviados.');}
   if(!Number.isSafeInteger(input.revision)||input.revision<0)throw fail(400,'Atualize as informações antes de salvar.');
   body=JSON.stringify({revision:input.revision,plan:validatePlan(input.plan),legacy:!input.plan.contextKey});
  }
  const object=env.ATLAS_HISTORIA.get(env.ATLAS_HISTORIA.idFromName('horarios-luiz-eduardo'));
  return await object.fetch(new Request(request.url,{method:request.method,headers:{'X-Schedule-Authorized':'1','Content-Type':'application/json'},body}));
 }catch(e){return json({error:e.status?e.message:'Não foi possível salvar agora. Tente novamente.'},e.status||500)}
}
export async function scheduleStorage(request,storage,sql){
 if(request.headers.get('X-Schedule-Authorized')!=='1')return json({error:'Acesso não autorizado.'},403);
 const current=()=>{const row=sql.exec("SELECT value FROM settings WHERE id='school-schedule'").toArray()[0];return row?JSON.parse(row.value):{revision:0,plan:null,updatedAt:null}};
 if(request.method==='GET')return json(current());
 const input=await request.json();
 return storage.transactionSync(()=>{const saved=current();if(input.legacy&&Object.keys(saved.plan?.otherPlans||{}).length)return json({error:'Atualize a página para acessar todas as etapas e turnos antes de salvar.'},426);if(saved.revision!==input.revision)return json({error:'Há alterações mais recentes salvas em outro aparelho.',revision:saved.revision},409);const next={revision:saved.revision+1,plan:input.plan,updatedAt:new Date().toISOString()};sql.exec("INSERT OR REPLACE INTO settings(id,value) VALUES('school-schedule',?)",JSON.stringify(next));return json(next)});
}

