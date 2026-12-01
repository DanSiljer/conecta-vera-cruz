/* Find a valid timetable first, then improve same-day pairs without introducing conflicts. */
function solveSchedule(data,limit=160000){
 const periods=data.times.length,slots=periods*5,teachers=new Map(data.teachers.map(t=>[t.id,t])),classes=new Map(data.classes.map(c=>[c.id,c])),loads=new Map(data.loads.map(l=>[l.id,l])),groups=new Map(),tasks=[];
 for(const l of data.loads){if(!teachers.has(l.teacher))return {error:'Defina o professor de todas as disciplinas antes de gerar o horário.'};if(!classes.has(l.classId)||!Number.isInteger(l.count)||l.count<1)return {error:'Confira as turmas e a quantidade de aulas cadastradas.'};const key=JSON.stringify([l.classId,l.teacher,l.subject]);if(!groups.has(key))groups.set(key,{id:groups.size,classId:l.classId,teacher:l.teacher,total:0});const g=groups.get(key);g.total+=l.count;for(let n=0;n<l.count;n++)tasks.push({...l,serial:tasks.length,gid:g.id})}
 const groupList=[...groups.values()];
 for(const c of classes.values())if(tasks.filter(t=>t.classId===c.id).length>slots)return {error:`A turma ${c.name} tem mais aulas do que os ${slots} horários da semana.`};
 for(const t of teachers.values())if(tasks.filter(l=>l.teacher===t.id).length>t.avail.slice(0,slots).filter(Boolean).length)return {error:`${t.name} tem mais aulas atribuídas do que horários disponíveis. Confira seus dias e horários.`};
 const output=s=>s.map(({serial,gid,options,...l})=>l);
 function validSeed(schedule){if(!Array.isArray(schedule)||schedule.length!==tasks.length)return null;const counts=new Map(),ut=new Set(),uc=new Set(),available=new Map();for(const t of tasks){if(!available.has(t.id))available.set(t.id,[]);available.get(t.id).push(t)}const result=[];for(const s of schedule){const l=loads.get(s.id),t=available.get(s.id)?.pop();if(!l||!t||l.teacher!==s.teacher||l.classId!==s.classId||l.subject!==s.subject||!Number.isInteger(s.slot)||s.slot<0||s.slot>=slots||!teachers.get(s.teacher)?.avail[s.slot])return null;const a=s.teacher+':'+s.slot,b=s.classId+':'+s.slot;if(ut.has(a)||uc.has(b))return null;ut.add(a);uc.add(b);counts.set(s.id,(counts.get(s.id)||0)+1);result.push({...t,slot:s.slot})}return data.loads.every(l=>counts.get(l.id)===l.count)?result:null}
 let feasible=validSeed(data.schedule);
 if(!feasible){
  const deadline=Date.now()+1800;let nodes=0;const usedT=new Set(),usedC=new Set(),placed=[];
  const candidates=new Map(tasks.map(t=>[t.serial,Array.from({length:slots},(_,s)=>s).filter(s=>teachers.get(t.teacher).avail[s]).sort(()=>Math.random()-.5)]));
  function search(left){if(!left.length)return true;if(++nodes>limit||Date.now()>deadline)return false;let best=-1,opts=[];for(let i=0;i<left.length;i++){const t=left[i];if(left.some((x,j)=>j<i&&x.id===t.id))continue;const o=candidates.get(t.serial).filter(s=>!usedT.has(t.teacher+':'+s)&&!usedC.has(t.classId+':'+s));if(!o.length)return false;if(best<0||o.length<opts.length){best=i;opts=o}}const t=left[best],rest=left.filter((_,i)=>i!==best);for(const slot of opts){usedT.add(t.teacher+':'+slot);usedC.add(t.classId+':'+slot);placed.push({...t,slot});if(search(rest))return true;placed.pop();usedT.delete(t.teacher+':'+slot);usedC.delete(t.classId+':'+slot);if(nodes>limit||Date.now()>deadline)return false}return false}
  if(!search(tasks))return {error:'Não foi possível encaixar todas as aulas nos horários disponíveis. Confira as disponibilidades e a quantidade de aulas de cada professor.'};feasible=placed;
 }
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
if(typeof module!=='undefined')module.exports={solveSchedule};
