const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('./domain.js');
const {score}=require('./vendor/ius-scoring.js');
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
