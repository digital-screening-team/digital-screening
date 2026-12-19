const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('./domain.js');
const {score}=require('./vendor/ius-scoring.js');
test('switching edits parks a named draft with zero anxiety and restores it without losing data',()=>{
  const s=D.seed();s.draft={...D.newDraft(),title:'Незавершённый эпизод',thoughts:'Мои мысли',anxiety:0,step:3};
  const edit=D.selectDraft(s,'edit:sample-1');
  assert.equal(s.draft.title,'Незавершённый эпизод');
  assert.equal(edit.draft.editId,'sample-1');assert.equal(edit.pausedDrafts.length,1);
  const restored=D.selectDraft(JSON.parse(JSON.stringify(edit)),'new');
  assert.equal(restored.draft.thoughts,'Мои мысли');assert.equal(restored.draft.anxiety,0);assert.equal(restored.draft.step,3);
  assert.equal(restored.pausedDrafts[0].editId,'sample-1');
});
test('returning to the same edit keeps unsaved changes rather than rebuilding from the saved entry',()=>{
  let s=D.selectDraft(D.seed(),'edit:sample-1');s.draft.title='Исправленный заголовок';s.draft.step=2;
  s=D.selectDraft(s,'edit:sample-1');
  assert.equal(s.draft.title,'Исправленный заголовок');assert.equal(s.draft.step,2);assert.equal(s.pausedDrafts.length,0);
  assert.notEqual(s.entries[0].title,s.draft.title);
});
test('visiting an empty form does not create a meaningful blocking draft',()=>{
  const s=D.seed();s.draft={...D.newDraft(),step:2};
  assert(!D.hasDraftContent(s.draft));
  assert(D.hasDraftContent({...s.draft,anxiety:0}));
  const next=D.selectDraft(s,'edit:sample-1');
  assert.equal(next.pausedDrafts.length,0);
  assert.throws(()=>D.selectDraft(s,'edit:missing'));
});
test('game results contain only numerical results of the exact game, without private fields',()=>{
  const s=D.seed(),privateEntry={...s.entries[0],gameId:'expedition-demo'};
  const other={...s.entries[1],gameId:'workshop-demo',title:'Private other game'};
  const unlinked={...s.entries[1],gameId:null,game:'Экспедиция · пример'};
  const rows=D.gameResults([...s.entries,privateEntry,other,unlinked],'expedition-demo');
  assert.deepEqual(rows.map(r=>r.value),[7,5]);
  assert(rows.every(r=>Object.keys(r).sort().join(',')==='createdAt,kind,value'));
  assert.deepEqual(D.gameResults(s.entries,'unassigned'),[]);
});
test('organizer receives the IUS total only for a participant in that game, without questionnaire answers',()=>{
  const s=D.seed();s.joinedGameIds=['expedition-demo'];
  const snapshot=D.organizerSnapshot(s,'expedition-demo');
  assert.equal(snapshot.iusTotal,81);assert(snapshot.participant);
  assert(!('answers' in snapshot));assert(!('iusResults' in snapshot));
  assert.deepEqual(D.organizerSnapshot(s,'workshop-demo'),{participant:false,iusTotal:null,results:[],entries:[]});
  assert.deepEqual(D.organizerSnapshot(s,'unknown'),{participant:false,iusTotal:null,results:[],entries:[]});
});
test('game linkage requires a stable known ID and personal records discard stale game data',()=>{
  const d={...D.newDraft(),title:'Пример',context:'game',game:'Произвольное имя'};
  assert.throws(()=>D.record(d,{},0,'id','now'));
  const r=D.record({...d,context:'life',gameId:'expedition-demo'},{},0,'id','now');
  assert.equal(r.gameId,null);assert.equal(r.game,'');
});
test('IUS is stored once and calibration has a single explicit completion',()=>{
  const s=D.fresh(),result={total:81,answers:Array(27).fill(3)};
  const next=D.saveIus(s,result);
  assert.equal(s.iusResults.length,0);assert.equal(next.iusResults.length,1);
  assert.throws(()=>D.saveIus(next,result));
  assert.throws(()=>D.completeCalibration(s,'now'));
  s.anchors={4:{situation:'Пример'}};
  const done=D.completeCalibration(s,'now');
  assert.equal(done.calibrationCompletedAt,'now');assert.throws(()=>D.completeCalibration(done,'later'));
});
test('record keeps the personal anchor from the moment of recording',()=>{
  const anchors={4:{situation:'Первоначальный ориентир'}};
  const draft={...D.newDraft(),title:' Проба ',anxiety:4};
  const record=D.record(draft,anchors,2,'r1','2026-12-19T10:00:00Z');
  anchors[4].situation='Новый ориентир';draft.feelings.push('Интерес');
  assert.equal(record.anchorSnapshot.situation,'Первоначальный ориентир');
  assert.equal(record.anchorVersion,2);assert.equal(record.title,'Проба');assert.deepEqual(record.feelings,[]);
});
test('zero anxiety is valid and an empty title or invalid level is rejected',()=>{
  const base={...D.newDraft(),title:'Эпизод',anxiety:0};
  assert.equal(D.record(base,{},1,'r','now').anxiety,0);
  assert.throws(()=>D.record({...base,title:' '},{},1,'r','now'));
  assert.throws(()=>D.record({...base,anxiety:11},{},1,'r','now'));
});
test('followup preserves the original state and appends a separate observation',()=>{
  const e=D.record({...D.newDraft(),title:'Ситуация',anxiety:7},{},0,'r1','before');
  const next=D.followup(e,{after:4,note:'Наблюдение',practiceId:'practice-1'},'after');
  assert.equal(e.followups.length,0);assert.equal(next.anxiety,7);assert.equal(next.createdAt,'before');
  assert.deepEqual(next.followups,[{after:4,note:'Наблюдение',practiceId:'practice-1',createdAt:'after'}]);
});
test('storage state round-trips and rejects malformed questionnaire drafts',()=>{
  const s=D.seed(new Date('2026-12-19T10:00:00Z'));
  assert(D.isState(JSON.parse(JSON.stringify(s))));
  assert(!D.isState({...s,iusDraft:[1,2]}));
  assert(!D.isState({...s,iusDraft:Array(27).fill(9)}));
});
test('summary counts life and game records without combining different scales',()=>{
  const s=D.summary(D.seed().entries);assert.equal(s.count,3);assert.equal(s.life,2);assert.equal(s.game,1);
  assert.equal(s.feelings.find(([f])=>f==='Интерес')[1],2);assert(!('ius' in s));
});
test('unchanged IUS scorer handles every attainable total and range boundary',()=>{
  for(let total=27;total<=135;total++){
    let remaining=total-27;const answers=Array.from({length:27},()=>{const add=Math.min(4,remaining);remaining-=add;return 1+add;});
    const r=score(answers);assert.equal(r.total,total);assert.equal(r.bandIndex,total<=62?0:total<=98?1:2);
  }
  assert.throws(()=>score(Array(26).fill(3)));assert.throws(()=>score(Array(27).fill(0)));
});


test('organizer sees full entries and observations of only the selected game, without calibration or unrelated data',()=>{
  const s=D.seed(),game=s.entries.find(e=>e.context==='game');
  game.otherFeeling='Своё чувство';game.anchorSnapshot={situation:'Личный пример калибровки'};
  const other={...game,id:'other-game',gameId:'workshop-demo',thoughts:'Из другой игры'};
  const unlinked={...game,id:'unlinked',gameId:null};
  s.entries.push(other,unlinked);
  const snapshot=D.organizerSnapshot(s,'expedition-demo');
  assert.equal(snapshot.entries.length,1);
  const entry=snapshot.entries[0];
  assert.equal(entry.id,game.id);assert.equal(entry.title,game.title);
  for(const key of ['feelings','otherFeeling','thoughts','body','action','uncertainty','anxiety','followups'])assert.deepEqual(entry[key],game[key]);
  assert(!('anchorSnapshot' in entry));assert(!('iusResults' in snapshot));
  entry.followups[0].note='Changed copy';assert.notEqual(game.followups[0].note,'Changed copy');
  assert.deepEqual(D.gameEntries(s.entries,'unknown'),[]);
});
