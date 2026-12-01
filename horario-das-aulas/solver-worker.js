importScripts('/horario-das-aulas/solver.js?v=diagnostico-20261201');
self.onmessage=event=>{try{const result=solveSchedule(event.data,600000,text=>self.postMessage({type:'progress',text}));self.postMessage({type:'result',result})}catch{self.postMessage({type:'result',result:{error:'Não foi possível concluir a geração. Confira os cadastros e tente novamente.'}})}};
