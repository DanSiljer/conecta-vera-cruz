/* Place each pair of lessons on the same day; prefer consecutive periods. */
function solveSchedule(data,limit=160000){
 const periods=data.times.length,slots=periods*5,teachers=new Map(data.teachers.map(t=>[t.id,t])),groups=new Map();
 for(const l of data.loads){if(!teachers.has(l.teacher))return {error:'Defina o professor de todas as disciplinas antes de gerar a grade.'};if(!Number.isInteger(l.count)||l.count<1)return {error:'Confira a quantidade de aulas de cada disciplina.'};const key=JSON.stringify([l.teacher,l.classId,l.subject]);if(!groups.has(key))groups.set(key,{key,teacher:l.teacher,classId:l.classId,subject:l.subject,lessons:[]});for(let n=0;n<l.count;n++)groups.get(key).lessons.push(l)}
 for(const c of data.classes)if(data.loads.filter(l=>l.classId===c.id).reduce((n,l)=>n+l.count,0)>slots)return {error:`A turma ${c.name} tem mais aulas do que os ${slots} horários da semana.`};
 for(const t of data.teachers)if(data.loads.filter(l=>l.teacher===t.id).reduce((n,l)=>n+l.count,0)>t.avail.slice(0,slots).filter(Boolean).length)return {error:`${t.name} tem mais aulas atribuídas do que horários disponíveis.`};
 // A day with five periods accommodates at most two pairs. Keep as many pairs as capacity permits.
 for(const g of groups.values()){g.days=Array.from({length:5},(_,d)=>Array.from({length:periods},(_,p)=>d*periods+p).filter(s=>teachers.get(g.teacher).avail[s]));g.pairs=Math.min(Math.floor(g.lessons.length/2),g.days.reduce((n,a)=>n+Math.floor(a.length/2),0))}
 function reducePairs(list,capacity){while(list.reduce((n,g)=>n+g.pairs,0)>capacity){const candidates=list.filter(g=>g.pairs>0).sort((a,b)=>b.lessons.length-a.lessons.length||a.key.localeCompare(b.key));if(!candidates.length)break;candidates[0].pairs--}}
 for(const c of data.classes)reducePairs([...groups.values()].filter(g=>g.classId===c.id),Math.floor(periods/2)*5);
 for(const t of data.teachers)reducePairs([...groups.values()].filter(g=>g.teacher===t.id),Array.from({length:5},(_,d)=>Math.floor(t.avail.slice(d*periods,(d+1)*periods).filter(Boolean).length/2)).reduce((a,b)=>a+b,0));
 const tasks=[];let nextId=0;
 for(const g of groups.values()){
  const days=g.days,pairs=g.pairs;
  let offset=0;
  for(const size of [2,1]){const count=size===2?pairs:g.lessons.length-pairs*2;for(let i=0;i<count;i++){
   const options=[];for(let day=0;day<5;day++){const a=days[day];if(size===1)a.forEach(s=>options.push({slots:[s],day,rank:1}));else for(let x=0;x<a.length;x++)for(let y=x+1;y<a.length;y++){const p=a[x]%periods,q=a[y]%periods;const consecutive=q===p+1&&data.times[p][1]===data.times[q][0];options.push({slots:[a[x],a[y]],day,rank:consecutive?0:q===p+1?1:2})}}
   options.forEach(o=>o.random=Math.random());options.sort((a,b)=>a.rank-b.rank||a.random-b.random);
   tasks.push({id:nextId++,group:g,ordinal:i,size,lessons:g.lessons.slice(offset,offset+size),options});offset+=size;
  }}
 }
 const usedT=new Set(),usedC=new Set(),daily=new Map(),chosen=new Map(),result=[];let nodes=0,timedOut=false;const deadline=Date.now()+5000;
 const orderKey=(t,o)=>o.slots[0];
 function legal(t,o){
  if(o.slots.some(s=>usedT.has(t.group.teacher+':'+s)||usedC.has(t.group.classId+':'+s)))return false;
  for(const c of chosen.values())if(c.task.group===t.group&&c.task.size===t.size&&((c.task.ordinal<t.ordinal&&orderKey(t,o)<=orderKey(c.task,c.option))||(c.task.ordinal>t.ordinal&&orderKey(t,o)>=orderKey(c.task,c.option))))return false;
  return true;
 }
 function search(left){if(!left.length)return true;if(++nodes>limit||Date.now()>deadline){timedOut=true;return false}let best=-1,options=[],score=Infinity;for(let i=0;i<left.length;i++){const t=left[i];if(left.some((other,j)=>j<i&&other.group===t.group&&other.size===t.size))continue;const available=t.options.filter(o=>legal(t,o));if(!available.length)return false;const weight=available.length/(t.size*t.size);if(weight<score){best=i;options=available;score=weight}}
  const t=left[best],rest=left.filter((_,i)=>i!==best);options.sort((a,b)=>t.group.lessons.length>10?a.slots[0]-b.slots[0]||a.rank-b.rank:(daily.get(t.group.key+':'+a.day)||0)-(daily.get(t.group.key+':'+b.day)||0)||a.rank-b.rank||a.random-b.random);for(const o of options){const key=t.group.key+':'+o.day;daily.set(key,(daily.get(key)||0)+t.size);chosen.set(t.id,{task:t,option:o});o.slots.forEach((s,i)=>{usedT.add(t.group.teacher+':'+s);usedC.add(t.group.classId+':'+s);result.push({...t.lessons[i],slot:s})});if(search(rest))return true;for(const s of o.slots){usedT.delete(t.group.teacher+':'+s);usedC.delete(t.group.classId+':'+s);result.pop()}daily.set(key,daily.get(key)-t.size);chosen.delete(t.id);if(timedOut)return false}return false;
 }
 return search(tasks)?{schedule:result}:{error:timedOut?'Não foi possível concluir a organização em duplas nesta tentativa. Tente gerar novamente ou amplie as disponibilidades dos professores.':'Não foi possível organizar todas as aulas em duplas nos dias disponíveis. Confira os dias dos professores e as quantidades de aulas. As disciplinas com quantidade semanal ímpar podem ter uma aula isolada.'};
}
if(typeof module!=='undefined')module.exports={solveSchedule};
