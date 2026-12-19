(function(root){
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  function fresh(){return {version:1,onboarded:false,persistent:false,profile:{name:'Участник'},anchorVersion:0,anchors:{},iusResults:[],iusDraft:Array(27).fill(null),entries:[],draft:null};}
  function newDraft(){return {title:'',context:'life',game:'',stage:'',anxiety:null,uncertainty:'',feelings:[],thoughts:'',body:'',action:''};}
  function record(draft,anchors,anchorVersion,id,now){
    if(!draft.title?.trim())throw new Error('Нужно название ситуации.');
    if(draft.anxiety!==null&&(!Number.isInteger(draft.anxiety)||draft.anxiety<0||draft.anxiety>10))throw new Error('Баллы от 0 до 10.');
    return {...copy(draft),id,title:draft.title.trim(),createdAt:now,anchorVersion,anchorSnapshot:draft.anxiety===null?null:copy(anchors[draft.anxiety]||null),followups:[],isDemo:false};
  }
  function followup(entry,values,now){return {...copy(entry),followups:[...(entry.followups||[]),{practiceId:values.practiceId||null,note:values.note||'',after:values.after??null,createdAt:now}]};}
  function isState(s){return !!s&&s.version===1&&typeof s.onboarded==='boolean'&&typeof s.persistent==='boolean'&&s.profile&&typeof s.profile.name==='string'&&s.anchors&&typeof s.anchors==='object'&&Number.isInteger(s.anchorVersion)&&Array.isArray(s.entries)&&s.entries.every(e=>typeof e.id==='string'&&typeof e.title==='string'&&typeof e.createdAt==='string'&&Array.isArray(e.feelings)&&Array.isArray(e.followups))&&Array.isArray(s.iusResults)&&s.iusResults.every(r=>Number.isInteger(r.total)&&r.total>=27&&r.total<=135)&&Array.isArray(s.iusDraft)&&s.iusDraft.length===27&&s.iusDraft.every(v=>v===null||(Number.isInteger(v)&&v>=1&&v<=5));}
  function summary(entries){const counts={};for(const e of entries)for(const f of e.feelings)counts[f]=(counts[f]||0)+1;return {count:entries.length,life:entries.filter(e=>e.context==='life').length,game:entries.filter(e=>e.context==='game').length,feelings:Object.entries(counts).sort((a,b)=>b[1]-a[1])};}
  function seed(now=new Date()){
    const s=fresh();s.onboarded=true;s.profile.name='Саша';s.anchorVersion=1;
    s.anchors={0:{situation:'Спокойный вечер дома',emotions:'Спокойствие',thoughts:'Можно никуда не торопиться',body:'Плечи расслаблены',action:'Занимаюсь своим делом'},4:{situation:'Нужно высказать идею в знакомой команде',emotions:'Волнение и интерес',thoughts:'А вдруг меня не поймут?',body:'Немного напрягаются плечи',action:'Делаю паузу и начинаю говорить'},7:{situation:'Выступление перед незнакомыми людьми',emotions:'Страх и растерянность',thoughts:'Могу забыть слова',body:'Сердце бьётся быстрее',action:'Ищу опору в плане'},10:{situation:'Мой личный максимум волнения',emotions:'Очень сильное волнение',thoughts:'Сложно сосредоточиться',body:'Сильное напряжение',action:'Нужны время и поддержка'}};
    const date=days=>new Date(now.getTime()-days*86400000).toISOString();
    const examples=[{id:'sample-1',title:'Предложил идею на встрече команды',context:'life',anxiety:4,uncertainty:'partly',feelings:['Волнение','Интерес'],thoughts:'Боялся, что идея покажется странной.',body:'Плечи напряглись.',action:'Рассказал идею и задал один вопрос.',days:0},{id:'sample-2',title:'Не понял, какое сообщение наше',context:'game',game:'Экспедиция',stage:'Радиосвязь',anxiety:7,uncertainty:'unclear',feelings:['Растерянность','Раздражение'],thoughts:'Нужно сразу найти правильный ответ.',body:'Сжались ладони.',action:'Сравнил варианты с командой.',days:1},{id:'sample-3',title:'Начал незнакомое задание',context:'life',anxiety:3,uncertainty:'partly',feelings:['Интерес'],thoughts:'Могу начать с маленькой пробы.',body:'Чувствовал себя спокойно.',action:'Попробовал первый вариант.',days:3}];
    s.entries=examples.map(e=>({...newDraft(),...e,createdAt:date(e.days),anchorVersion:1,anchorSnapshot:copy(s.anchors[e.anxiety]||null),followups:[],isDemo:true}));
    s.entries[1].followups=[{practiceId:'practice-6',note:'Попросил товарища помочь сравнить варианты.',after:5,createdAt:date(1)}];
    s.iusResults=[{id:'sample-ius',answers:Array(27).fill(3),total:81,bandIndex:1,createdAt:date(4),version:'ius-27-v1',isDemo:true}];return s;
  }
  const api={fresh,newDraft,record,followup,isState,summary,seed};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ScreeningDomain=api;
})(typeof window!=='undefined'?window:this);
