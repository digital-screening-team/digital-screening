(function(root){
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  function fresh(){return {version:1,onboarded:false,persistent:false,profile:{name:'Участник'},anchorVersion:0,anchors:{},iusResults:[],iusDraft:Array(27).fill(null),entries:[],draft:null,pausedDrafts:[],calibrationCompletedAt:null,joinedGameIds:games.map(g=>g.id)};}
  const games=[{id:'expedition-demo',name:'Экспедиция · пример'},{id:'workshop-demo',name:'Мастерская · пример'}];
  function newDraft(){return {title:'',kind:'diary',context:'life',gameId:null,game:'',stage:'',anxiety:null,uncertainty:'',feelings:[],thoughts:'',body:'',action:''};}
  function record(draft,anchors,anchorVersion,id,now){
    if(draft.context==='game'&&!games.some(g=>g.id===draft.gameId))throw new Error('Выбери конкретную игру.');
    if(!draft.title?.trim())throw new Error('Нужно название ситуации.');
    if(draft.anxiety!==null&&(!Number.isInteger(draft.anxiety)||draft.anxiety<0||draft.anxiety>10))throw new Error('Баллы от 0 до 10.');
    return {...copy(draft),id,gameId:draft.context==='game'?draft.gameId:null,game:draft.context==='game'?games.find(g=>g.id===draft.gameId).name:'',title:draft.title.trim(),createdAt:now,anchorVersion,anchorSnapshot:draft.anxiety===null?null:copy(anchors[draft.anxiety]||null),followups:[],isDemo:false};
  }
  function followup(entry,values,now){return {...copy(entry),followups:[...(entry.followups||[]),{practiceId:values.practiceId||null,note:values.note||'',after:values.after??null,createdAt:now}]};}
  function isState(s){return !!s&&s.version===1&&typeof s.onboarded==='boolean'&&typeof s.persistent==='boolean'&&s.profile&&typeof s.profile.name==='string'&&s.anchors&&typeof s.anchors==='object'&&Number.isInteger(s.anchorVersion)&&Array.isArray(s.entries)&&s.entries.every(e=>typeof e.id==='string'&&typeof e.title==='string'&&typeof e.createdAt==='string'&&Array.isArray(e.feelings)&&Array.isArray(e.followups))&&Array.isArray(s.iusResults)&&s.iusResults.every(r=>Number.isInteger(r.total)&&r.total>=27&&r.total<=135)&&Array.isArray(s.iusDraft)&&s.iusDraft.length===27&&s.iusDraft.every(v=>v===null||(Number.isInteger(v)&&v>=1&&v<=5));}
  function summary(entries){const counts={};for(const e of entries)for(const f of e.feelings)counts[f]=(counts[f]||0)+1;return {count:entries.length,life:entries.filter(e=>e.context==='life').length,game:entries.filter(e=>e.context==='game').length,feelings:Object.entries(counts).sort((a,b)=>b[1]-a[1])};}
  function seed(now=new Date()){
    const s=fresh();s.onboarded=true;s.profile.name='Саша';s.anchorVersion=1;
    s.calibrationCompletedAt=now.toISOString();
    s.anchors={0:{situation:'Спокойный вечер дома',emotions:'Спокойствие',thoughts:'Можно никуда не торопиться',body:'Плечи расслаблены',action:'Занимаюсь своим делом'},4:{situation:'Нужно высказать идею в знакомой команде',emotions:'Волнение и интерес',thoughts:'А вдруг меня не поймут?',body:'Немного напрягаются плечи',action:'Делаю паузу и начинаю говорить'},7:{situation:'Выступление перед незнакомыми людьми',emotions:'Страх и растерянность',thoughts:'Могу забыть слова',body:'Сердце бьётся быстрее',action:'Ищу опору в плане'},10:{situation:'Мой личный максимум волнения',emotions:'Очень сильное волнение',thoughts:'Сложно сосредоточиться',body:'Сильное напряжение',action:'Нужны время и поддержка'}};
    const date=days=>new Date(now.getTime()-days*86400000).toISOString();
    const examples=[{id:'sample-1',title:'Предложил идею на встрече команды',context:'life',anxiety:4,uncertainty:'partly',feelings:['Волнение','Интерес'],thoughts:'Боялся, что идея покажется странной.',body:'Плечи напряглись.',action:'Рассказал идею и задал один вопрос.',days:0},{id:'sample-2',title:'Не понял, какое сообщение наше',context:'game',gameId:'expedition-demo',game:'Экспедиция · пример',stage:'Радиосвязь',anxiety:7,uncertainty:'unclear',feelings:['Растерянность','Раздражение'],thoughts:'Нужно сразу найти правильный ответ.',body:'Сжались ладони.',action:'Сравнил варианты с командой.',days:1},{id:'sample-3',title:'Начал незнакомое задание',context:'life',anxiety:3,uncertainty:'partly',feelings:['Интерес'],thoughts:'Могу начать с маленькой пробы.',body:'Чувствовал себя спокойно.',action:'Попробовал первый вариант.',days:3}];
    s.entries=examples.map(e=>({...newDraft(),...e,createdAt:date(e.days),anchorVersion:1,anchorSnapshot:copy(s.anchors[e.anxiety]||null),followups:[],isDemo:true}));
    s.entries[1].followups=[{practiceId:'practice-6',note:'Попросил товарища помочь сравнить варианты.',after:5,createdAt:date(1)}];
    s.iusResults=[{id:'sample-ius',answers:Array(27).fill(3),total:81,bandIndex:1,createdAt:date(4),version:'ius-27-v1',isDemo:true}];return s;
  }

  // Demo projection only. Production must authorize and filter on the server.
  function gameResults(entries,gameId){
    if(!games.some(g=>g.id===gameId))return [];
    return entries.filter(e=>e.context==='game'&&e.gameId===gameId).flatMap(e=>{
      const rows=e.anxiety===null||e.anxiety===undefined?[]:[{createdAt:e.createdAt,value:e.anxiety,kind:'initial'}];
      for(const f of e.followups||[])if(f.after!==null&&f.after!==undefined)rows.push({createdAt:f.createdAt,value:f.after,kind:'followup'});
      return rows;
    }).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
  }
  function gameEntries(entries,gameId){
    if(!games.some(g=>g.id===gameId))return [];
    const fields=['id','kind','title','createdAt','context','gameId','game','stage','anxiety','uncertainty','feelings','otherFeeling','thoughts','body','action','followups','isDemo'];
    return entries.filter(e=>e.context==='game'&&e.gameId===gameId).map(e=>copy(Object.fromEntries(fields.filter(k=>e[k]!==undefined).map(k=>[k,e[k]]))));
  }
  function organizerSnapshot(state,gameId){
    if(!games.some(g=>g.id===gameId)||!(state.joinedGameIds||[]).includes(gameId))return {participant:false,iusTotal:null,results:[],entries:[]};
    return {participant:true,iusTotal:state.iusResults[0]?.total??null,results:gameResults(state.entries,gameId),entries:gameEntries(state.entries,gameId)};
  }
  function saveIus(state,result){
    if(state.iusResults.length)throw new Error('IUS уже пройден. Результат сохранён.');
    return {...copy(state),iusResults:[copy(result)],iusDraft:Array(27).fill(null)};
  }
  function completeCalibration(state,now){
    if(state.calibrationCompletedAt)throw new Error('Калибровка уже завершена.');
    if(!Object.keys(state.anchors).length)throw new Error('Сначала сохрани личные ориентиры.');
    return {...copy(state),calibrationCompletedAt:now};
  }

  function hasDraftContent(d){return !!d&&(!!d.editId||['title','otherFeeling','thoughts','body','action','game','stage','uncertainty'].some(k=>typeof d[k]==='string'&&d[k].trim())||(d.feelings||[]).length>0||(d.anxiety!==null&&d.anxiety!==undefined)||d.context==='game');}
  function draftKey(d){return d?.editId?'edit:'+d.editId:'new';}
  function selectDraft(state,key){
    const s=copy(state),pool=[...(s.pausedDrafts||[])];
    if(hasDraftContent(s.draft))pool.push(s.draft);
    let next=pool.find(d=>draftKey(d)===key);
    if(!next&&key==='new')next={...newDraft(),step:1};
    if(!next&&key.startsWith('edit:')){
      const e=s.entries.find(e=>'edit:'+e.id===key);
      if(e)next={...newDraft(),...copy(e),editId:e.id,step:1};
    }
    if(!next)throw new Error('Эта незавершённая запись больше недоступна.');
    s.pausedDrafts=pool.filter((d,i)=>draftKey(d)!==key&&pool.findLastIndex(other=>draftKey(other)===draftKey(d))===i);
    s.draft=next;return s;
  }

  const api={fresh,newDraft,record,followup,isState,summary,seed,games,gameResults,gameEntries,organizerSnapshot,hasDraftContent,draftKey,selectDraft,saveIus,completeCalibration};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ScreeningDomain=api;
})(typeof window!=='undefined'?window:this);
