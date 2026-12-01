function analyzeSchedule(data){
 const periods=data.times.length,slots=periods*5,teachers=new Map(data.teachers.map(t=>[t.id,t])),issues=[],pop=v=>{v=v-((v>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return (((v+(v>>>4))&0x0F0F0F0F)*0x01010101)>>>24},masks=new Map(data.teachers.map(t=>[t.id,t.avail.slice(0,slots).reduce((m,v,s)=>v?m|(1<<s):m,0)]));
 for(const l of data.loads)if(!l.teacher||!teachers.has(l.teacher))issues.push({kind:'assignment',classId:l.classId,message:`${data.classes.find(c=>c.id===l.classId)?.name||'Turma'}: escolha o professor de ${l.subject} (${l.count} aulas por semana).`});
 if(issues.length)return issues;
 const totals=new Map(data.teachers.map(t=>[t.id,data.loads.filter(l=>l.teacher===t.id).reduce((n,l)=>n+l.count,0)]));
 for(const t of data.teachers){const required=totals.get(t.id),available=pop(masks.get(t.id));if(required>available)issues.push({kind:'teacher',teacherId:t.id,message:`${t.name}: ${required} aulas atribuídas para ${available} horários disponíveis. Faltam ${required-available} horários. Amplie os dias disponíveis ou transfira aulas para outro professor.`})}
 for(const c of data.classes){const loads=data.loads.filter(l=>l.classId===c.id),total=loads.reduce((n,l)=>n+l.count,0);if(total>slots){issues.push({kind:'class',classId:c.id,message:`${c.name}: ${total} aulas para ${slots} horários semanais. Reduza ${total-slots} aulas ou ajuste a quantidade de aulas por dia.`});continue}const demand=new Map();for(const l of loads)demand.set(l.teacher,(demand.get(l.teacher)||0)+l.count);const ids=[...demand.keys()];if(ids.length>16)continue;const unions=new Int32Array(1<<ids.length),counts=new Uint16Array(1<<ids.length);for(let set=1;set<unions.length;set++){const bit=set&-set,index=31-Math.clz32(bit),prev=set^bit;unions[set]=unions[prev]|masks.get(ids[index]);counts[set]=counts[prev]+demand.get(ids[index]);const available=pop(unions[set]);if(counts[set]>available){const names=ids.filter((_,i)=>set&(1<<i)).map(id=>teachers.get(id).name);issues.push({kind:'class',classId:c.id,message:`${c.name}: as aulas de ${names.join(', ')} somam ${counts[set]}, mas esses professores oferecem apenas ${available} horários diferentes para esta turma. É necessário ampliar os dias disponíveis ou rever os responsáveis pelas aulas.`});break}}}
 if(issues.length)return issues;
 for(let set=1;set<32;set++){let mask=0;const names=[];for(let day=0;day<5;day++)if(set&(1<<day)){mask|=((1<<periods)-1)<<(day*periods);names.push(['segunda','terça','quarta','quinta','sexta'][day])}let minimum=0;for(const t of data.teachers)minimum+=Math.max(0,totals.get(t.id)-pop(masks.get(t.id)&~mask));const capacity=data.classes.length*pop(mask);if(minimum>capacity){issues.push({kind:'days',message:`Nos dias ${names.join(' e ')}, é preciso encaixar pelo menos ${minimum} aulas, mas as turmas comportam ${capacity}. Disponibilize outros dias para alguns professores ou redistribua as aulas.`});break}}
 return issues;
}
function findFeasibleSchedule(data,tasks,limit=350000,progress){
 const periods=data.times.length,slots=periods*5,full=(2**slots-1)>>>0,teacherIds=data.teachers.map(t=>t.id),classIds=data.classes.map(c=>c.id),ti=new Map(teacherIds.map((id,i)=>[id,i])),ci=new Map(classIds.map((id,i)=>[id,i]));
 const pop=v=>{v=v-((v>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return (((v+(v>>>4))&0x0F0F0F0F)*0x01010101)>>>24};
 const available=data.teachers.map(t=>t.avail.slice(0,slots).reduce((mask,v,s)=>v?mask|(1<<s):mask,0)),tUsed=teacherIds.map(()=>0),cUsed=classIds.map(()=>0),tNeed=teacherIds.map(()=>0),cNeed=classIds.map(()=>0),edges=[],byKey=new Map();
 for(const task of tasks){const t=ti.get(task.teacher),c=ci.get(task.classId),key=t+':'+c;if(!byKey.has(key)){byKey.set(key,edges.length);edges.push({t,c,remaining:0,tasks:[],assigned:[]})}const edge=edges[byKey.get(key)];edge.tasks.push(task);edge.remaining++;tNeed[t]++;cNeed[c]++}
 const tEdges=teacherIds.map((_,t)=>edges.filter(e=>e.t===t)),cEdges=classIds.map((_,c)=>edges.filter(e=>e.c===c)),mask=e=>(available[e.t]&~tUsed[e.t]&~cUsed[e.c]&full)>>>0;
 function hall(list){const live=list.filter(e=>e.remaining);if(live.length>14)return true;const unions=new Int32Array(1<<live.length),counts=new Uint16Array(1<<live.length);for(let set=1;set<unions.length;set++){const bit=set&-set,i=31-Math.clz32(bit),prev=set^bit;unions[set]=unions[prev]|mask(live[i]);counts[set]=counts[prev]+live[i].remaining;if(pop(unions[set])<counts[set])return false}return true}
 const deadline=Date.now()+(data.searchMilliseconds||12000),memo=new Set();let nodes=0,stopped=false,lastProgress=Date.now();
 function search(left){if(!left)return true;if(++nodes>limit||Date.now()>deadline){stopped=true;return false}if(Date.now()-lastProgress>350){progress?.('Encaixando as aulas nos dias disponíveis…');lastProgress=Date.now()}
  for(let t=0;t<tNeed.length;t++)if(tNeed[t]>pop(available[t]&~tUsed[t]))return false;for(let c=0;c<cNeed.length;c++)if(cNeed[c]>slots-pop(cUsed[c]))return false;
  for(const list of cEdges)if(!hall(list))return false;for(const list of tEdges)if(!hall(list))return false;
  const key=tUsed.join(',')+'|'+cUsed.join(',')+'|'+edges.map(e=>e.remaining).join(',');if(memo.has(key))return false;
  let choices=null;
  function consider(options){if(!choices||options.length<choices.length)choices=options}
  for(let c=0;c<cNeed.length;c++)if(cNeed[c]&&cNeed[c]===slots-pop(cUsed[c])){let free=(full&~cUsed[c])>>>0;while(free){const bit=free&-free,slot=31-Math.clz32(bit);free^=bit;const opts=cEdges[c].filter(e=>e.remaining&&(mask(e)&bit)).map(e=>({e,slot}));if(!opts.length)return false;consider(opts)}}
  for(let t=0;t<tNeed.length;t++)if(tNeed[t]&&tNeed[t]===pop(available[t]&~tUsed[t])){let free=(available[t]&~tUsed[t]&full)>>>0;while(free){const bit=free&-free,slot=31-Math.clz32(bit);free^=bit;const opts=tEdges[t].filter(e=>e.remaining&&(mask(e)&bit)).map(e=>({e,slot}));if(!opts.length)return false;consider(opts)}}
  if(!choices){let best;for(const e of edges)if(e.remaining){const m=mask(e),n=pop(m);if(n<e.remaining)return false;if(!best||n-e.remaining<best.n-best.e.remaining)best={e,m,n}}let free=best.m;choices=[];while(free){const bit=free&-free;choices.push({e:best.e,slot:31-Math.clz32(bit)});free^=bit}}
  choices=choices.map(o=>({...o,random:Math.random()})).sort((a,b)=>{const pa=pop(mask(a.e))-a.e.remaining,pb=pop(mask(b.e))-b.e.remaining;return pa-pb||a.random-b.random});
  for(const {e,slot}of choices){const bit=1<<slot;e.remaining--;e.assigned.push(slot);tUsed[e.t]|=bit;cUsed[e.c]|=bit;tNeed[e.t]--;cNeed[e.c]--;if(search(left-1))return true;e.remaining++;e.assigned.pop();tUsed[e.t]&=~bit;cUsed[e.c]&=~bit;tNeed[e.t]++;cNeed[e.c]++;if(stopped)return false}if(memo.size<50000)memo.add(key);return false;
 }
 if(!search(tasks.length))return {error:stopped?'A busca precisa de mais tempo para combinar estes dias. Use Tentar novamente; seus cadastros foram mantidos.':'Estes dias disponíveis não permitem encaixar todas as aulas. Amplie a disponibilidade de um professor ou redistribua algumas aulas.',reason:stopped?'search_limit':'incompatible'};
 return {schedule:edges.flatMap(e=>e.tasks.map((task,i)=>({...task,slot:e.assigned[i]})))};
}

/* Find a valid timetable first, then improve same-day pairs without introducing conflicts. */
function solveSchedule(data,limit=350000,progress){
 const issues=analyzeSchedule(data);if(issues.length)return {error:'Revise os itens abaixo antes de gerar o horário.',issues,reason:'validation'};
 const periods=data.times.length,slots=periods*5,teachers=new Map(data.teachers.map(t=>[t.id,t])),classes=new Map(data.classes.map(c=>[c.id,c])),loads=new Map(data.loads.map(l=>[l.id,l])),groups=new Map(),tasks=[];
 for(const l of data.loads){if(!teachers.has(l.teacher))return {error:'Defina o professor de todas as disciplinas antes de gerar o horário.'};if(!classes.has(l.classId)||!Number.isInteger(l.count)||l.count<1)return {error:'Confira as turmas e a quantidade de aulas cadastradas.'};const key=JSON.stringify([l.classId,l.teacher,l.subject]);if(!groups.has(key))groups.set(key,{id:groups.size,classId:l.classId,teacher:l.teacher,total:0});const g=groups.get(key);g.total+=l.count;for(let n=0;n<l.count;n++)tasks.push({...l,serial:tasks.length,gid:g.id})}
 const groupList=[...groups.values()];
 for(const c of classes.values())if(tasks.filter(t=>t.classId===c.id).length>slots)return {error:`A turma ${c.name} tem mais aulas do que os ${slots} horários da semana.`};
 for(const t of teachers.values())if(tasks.filter(l=>l.teacher===t.id).length>t.avail.slice(0,slots).filter(Boolean).length)return {error:`${t.name} tem mais aulas atribuídas do que horários disponíveis. Confira seus dias e horários.`};
 const output=s=>s.map(({serial,gid,options,...l})=>l);
 function validSeed(schedule){if(!Array.isArray(schedule)||schedule.length!==tasks.length)return null;const counts=new Map(),ut=new Set(),uc=new Set(),available=new Map();for(const t of tasks){if(!available.has(t.id))available.set(t.id,[]);available.get(t.id).push(t)}const result=[];for(const s of schedule){const l=loads.get(s.id),t=available.get(s.id)?.pop();if(!l||!t||l.teacher!==s.teacher||l.classId!==s.classId||l.subject!==s.subject||!Number.isInteger(s.slot)||s.slot<0||s.slot>=slots||!teachers.get(s.teacher)?.avail[s.slot])return null;const a=s.teacher+':'+s.slot,b=s.classId+':'+s.slot;if(ut.has(a)||uc.has(b))return null;ut.add(a);uc.add(b);counts.set(s.id,(counts.get(s.id)||0)+1);result.push({...t,slot:s.slot})}return data.loads.every(l=>counts.get(l.id)===l.count)?result:null}
 let feasible=validSeed(data.schedule);
 if(!feasible){progress?.('Encaixando as aulas nos dias disponíveis…');const found=findFeasibleSchedule(data,tasks,limit,progress);if(!found.schedule)return found;feasible=found.schedule}
 progress?.('Aproximando as aulas da mesma disciplina…');
 if(!tasks.length)return {schedule:[]};
 const boards=new Map([...classes.keys()].map(id=>[id,Array(slots).fill(null)])),occupied=new Map([...teachers.keys()].map(id=>[id,Array(slots).fill(null)]));for(const l of feasible){boards.get(l.classId)[l.slot]=l;occupied.get(l.teacher)[l.slot]=l.serial}
 const dayCounts=g=>Array.from({length:5},(_,d)=>boards.get(g.classId).slice(d*periods,(d+1)*periods).filter(l=>l?.gid===g.id).length);
 function penalty(g){const board=boards.get(g.classId);let pairs=0,adjacent=0,excess=0;for(let d=0;d<5;d++){const start=d*periods,n=board.slice(start,start+periods).filter(l=>l?.gid===g.id).length;pairs+=Math.floor(n/2);excess+=Math.max(0,n-2);for(let p=0;p<periods-1;p++)if(board[start+p]?.gid===g.id&&board[start+p+1]?.gid===g.id&&data.times[p][1]===data.times[p+1][0]){adjacent++;p++}}return (Math.floor(g.total/2)-pairs)*(g.total===2?1000:750)+(pairs-adjacent)*1.5+excess*.15}
 let score=groupList.reduce((n,g)=>n+penalty(g),0),bestScore=score,best=feasible.map(l=>({...l}));const classIds=[...classes.keys()],deadline=Date.now()+2400;
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 for(let step=0;step<160000&&Date.now()<deadline;step++){
  const fraction=(step%18000)/18000,temp=step%18000<1000?200:Math.max(3,125*(1-fraction));let cid=pick(classIds),a=Math.floor(Math.random()*slots),b=Math.floor(Math.random()*slots);
  if(Math.random()<.65){const g=pick(groupList),odd=dayCounts(g).map((n,d)=>n%2?d:-1).filter(d=>d>=0);if(odd.length>=2){cid=g.classId;const day=pick(odd),target=pick(odd.filter(d=>d!==day)),board=boards.get(cid);a=pick(Array.from({length:periods},(_,p)=>day*periods+p).filter(s=>board[s]?.gid===g.id));b=target*periods+Math.floor(Math.random()*periods)}}
  if(a===b)continue;let affected=[cid];const mode=Math.random();if(mode<.08)affected=classIds;else if(mode<.28&&classIds.length>1)affected=[cid,pick(classIds.filter(c=>c!==cid))];const board=boards.get(cid);let positions=[a,b];if(mode>.94){const c=Math.floor(Math.random()*slots);if(c===a||c===b)continue;positions.push(c)}
  const moves=[];for(const id of affected){const arr=boards.get(id);for(let i=0;i<positions.length;i++)moves.push({classId:id,from:positions[i],to:positions[(i+1)%positions.length],lesson:arr[positions[i]]})}
  const ids=new Set(moves.filter(m=>m.lesson).map(m=>m.lesson.serial)),destinations=new Set();let legal=true;for(const m of moves){if(!m.lesson)continue;const key=m.lesson.teacher+':'+m.to,other=occupied.get(m.lesson.teacher)[m.to];if(!teachers.get(m.lesson.teacher).avail[m.to]||(other!==null&&!ids.has(other))||destinations.has(key)){legal=false;break}destinations.add(key)}if(!legal)continue;
  const gids=[...new Set(moves.filter(m=>m.lesson).map(m=>m.lesson.gid))],before=gids.reduce((n,g)=>n+penalty(groupList[g]),0);for(const m of moves)boards.get(m.classId)[m.to]=m.lesson;const after=gids.reduce((n,g)=>n+penalty(groupList[g]),0),delta=after-before;
  if(delta<=0||Math.random()<Math.exp(-delta/temp)){for(const m of moves)if(m.lesson)occupied.get(m.lesson.teacher)[m.from]=null;for(const m of moves)if(m.lesson){occupied.get(m.lesson.teacher)[m.to]=m.lesson.serial;m.lesson.slot=m.to}score+=delta;if(score<bestScore-.0001){bestScore=score;best=[...boards.values()].flat().filter(Boolean).map(l=>({...l}));if(bestScore===0)break}}
  else for(const m of moves)boards.get(m.classId)[m.from]=m.lesson;
 }
 return {schedule:output(best)};
}
if(typeof module!=='undefined')module.exports={solveSchedule,analyzeSchedule,findFeasibleSchedule};
