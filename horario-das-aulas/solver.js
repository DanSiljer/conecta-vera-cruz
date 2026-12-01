/* Constraint search: each teacher and class can occupy a slot only once. */
function solveSchedule(data,limit=160000){
 const tasks=[], slots=data.times.length*5, teachers=new Map(data.teachers.map(t=>[t.id,t]));
 for(const l of data.loads){const t=teachers.get(l.teacher);if(!t)return{error:'Há uma atribuição sem professor cadastrado.'};for(let i=0;i<l.count;i++)tasks.push({...l,options:t.avail.map((v,s)=>v?s:-1).filter(s=>s>=0&&s<slots)})}
 for(const c of data.classes)if(tasks.filter(t=>t.classId===c.id).length>slots)return{error:`A turma ${c.name} tem mais aulas do que os ${slots} horários da semana.`};
 for(const t of data.teachers)if(tasks.filter(x=>x.teacher===t.id).length>t.avail.filter(Boolean).length)return{error:`${t.name} tem mais aulas atribuídas do que horários disponíveis.`};
 const usedT={},usedC={},result=[];let nodes=0,timeout=false;
 function search(left){if(!left.length)return true;if(++nodes>limit){timeout=true;return false}let best=-1,opts=[];for(let i=0;i<left.length;i++){let x=left[i],o=x.options.filter(s=>!usedT[x.teacher+':'+s]&&!usedC[x.classId+':'+s]);if(!o.length)return false;if(best<0||o.length<opts.length){best=i;opts=o}}const x=left[best],rest=left.filter((_,i)=>i!==best);opts.sort(()=>Math.random()-.5);for(const s of opts){usedT[x.teacher+':'+s]=usedC[x.classId+':'+s]=true;result.push({...x,slot:s});if(search(rest))return true;result.pop();delete usedT[x.teacher+':'+s];delete usedC[x.classId+':'+s];if(timeout)return false}return false}
 return search(tasks)?{schedule:result.map(({options,...x})=>x)}:{error:timeout?'A busca atingiu o limite de tentativas. Tente gerar novamente ou amplie as disponibilidades.':'Não foi possível combinar todas as aulas com estas disponibilidades. Revise as cargas e os dias dos professores.'};
}
if(typeof module!=='undefined')module.exports={solveSchedule};
