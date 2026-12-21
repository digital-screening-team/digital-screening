import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createDiaryServer } from './diary.mjs';

test('account history across sessions and server restart, with isolation and recovery', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'diary-test-'));
  const password = 'fictional-passphrase-1';
  const nextPassword = 'fictional-passphrase-2';
  let server;
  let url;
  let origin;
  async function start() {
    origin = 'http://127.0.0.1';
    server = createDiaryServer({ dbPath: join(directory, 'diary.db'), origin }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = origin + ':' + server.address().port;
  }
  async function stop() {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    server = undefined;
  }
  t.after(async () => {
    if (server) await stop();
    await rm(directory, { recursive: true, force: true });
  });
  async function call(path, { data, cookie, from = origin } = {}) {
    const headers = {};
    if (cookie) headers.cookie = cookie;
    const options = { headers };
    if (data !== undefined) {
      headers['content-type'] = 'application/json';
      headers.origin = from;
      options.method = 'POST';
      options.body = JSON.stringify(data);
    }
    const response = await fetch(url + '/api/' + path, options);
    return {
      status: response.status,
      cookie: response.headers.get('set-cookie')?.split(';')[0],
      result: await response.json(),
    };
  }
  await start();
  assert.equal((await fetch(url + '/account/')).status, 200);
  assert.equal((await call('measurements')).status, 401);
  const a = await call('register', { data: { username: 'alpha', password, role: 'admin' } });
  assert.equal(a.status, 200);
  assert.equal(a.result.role, undefined);
  const b = await call('register', { data: { username: 'bravo', password } });
  assert.equal(b.status, 200);
  const login = await call('login', { data: { username: 'alpha', password } });
  assert.equal(login.status, 200);
  assert.equal((await call('diary')).status, 401);
  const snapshot = (await call('diary', { cookie:a.cookie })).result;
  snapshot.state.profile.name = 'Проверка';
  const save = cookie => call('diary', { cookie, data:snapshot });
  assert.equal((await save(a.cookie)).status, 200);
  assert.equal((await save(b.cookie)).status, 409);
  assert.equal((await call('diary', {cookie:b.cookie})).result.state.profile.name, 'bravo');
  assert.equal((await call('diary', {cookie:login.cookie})).result.state.profile.name, 'Проверка');
  snapshot.state.profile.name = 'Старая вкладка';
  assert.equal((await save(login.cookie)).status, 409);
  const data = { id: randomUUID(), level: 0, username: 'alpha' };
  const submit = (values = data, cookie = a.cookie) => call('measurements', { data: values, cookie });
  assert.equal((await call('measurements', { data, cookie: a.cookie, from: 'https://other.invalid' })).status, 403);
  assert.equal((await submit({ ...data, level: 11 })).status, 400);
  assert.equal((await submit(data, b.cookie)).status, 409);
  const [first, retry] = await Promise.all([submit(), submit()]);
  assert.equal(first.status, 200);
  assert.deepEqual(first, retry);
  assert.equal((await submit({ ...data, level: 2 })).status, 409);
  assert.deepEqual((await call('measurements', { cookie: b.cookie })).result, []);
  assert.equal((await call('measurements/' + data.id, { cookie: b.cookie })).status, 404);
  assert.deepEqual((await call('measurements', { cookie: login.cookie })).result, [first.result]);

  const mine = {cookie:a.cookie}, other = {cookie:b.cookie};
  assert.equal((await call('report',other)).status,403);
  assert.equal((await call('report?game=one',other)).status,403);
  const db = new DatabaseSync(join(directory, 'diary.db'));
  db.exec(`
    INSERT INTO game VALUES ('one','Первая'), ('two','Вторая');
    INSERT INTO membership SELECT id,'one','participant' FROM accounts WHERE username='alpha';
    INSERT INTO membership SELECT id,'two','participant' FROM accounts WHERE username='alpha';
    INSERT INTO membership SELECT id,'one','organizer' FROM accounts WHERE username='bravo';
  `);
  const diary = (await call('diary',mine)).result;
  for (const gameId of ['one','two']) diary.state.entries.push({
    ...diary.state.entries[0], kind:'diary', id:randomUUID(), gameId,context:'game',
    title:gameId,anchorSnapshot:'private-anchor',thoughts:'detail-'+gameId
  });
  diary.state.iusResults=[{total:27,answers:Array(27).fill(1)}];
  assert.equal((await call('diary',{...mine,data:diary})).status,200);
  const view=(await call('report?game=one',other)).result;
  assert.equal(view.length,1);
  assert.equal(view[0].entries.length,1);
  assert.equal(view[0].entries[0].thoughts,'detail-one');
  assert.ok(Number.isInteger(view[0].iusTotal));
  assert.doesNotMatch(JSON.stringify(view),/private-anchor|answers|detail-two|password|recovery/);
  assert.equal((await call('report?game=two',other)).status,403);
  assert.equal((await call('report',other)).status,403);
  db.exec("INSERT INTO administrators SELECT id FROM accounts WHERE username='bravo'");
  const full=(await call('report',other)).result;
  assert.equal(full.find(u=>u.username==='alpha').state.entries.length,3);
  assert.doesNotMatch(JSON.stringify(full),/password|recovery/);
  db.close();
  await stop();
  await start();
  assert.deepEqual((await call('measurements', { cookie: login.cookie })).result, [first.result]);
  assert.equal((await call('logout', { data: {}, cookie: login.cookie })).status, 200);
  assert.equal((await call('measurements', { cookie: login.cookie })).status, 401);
  const recovery = { username: 'alpha', password: nextPassword, recovery: a.result.recovery };
  const restored = await call('recover', { data: recovery });
  assert.equal(restored.status, 200);
  assert.equal((await call('recover', { data: recovery })).status, 401);
  assert.equal((await call('measurements', { cookie: a.cookie })).status, 401);
  assert.equal((await call('login', { data: { username: 'alpha', password } })).status, 401);
  assert.deepEqual((await call('measurements', { cookie: restored.cookie })).result, [first.result]);
});

test('game management is restricted to administrators, backups restore roles without sessions',async t=>{
  const {manage,permissions}=await import('./access.mjs');
  const {snapshot}=await import('./backups.mjs');
  const {readFileSync}=await import('node:fs');
  const dir=await mkdtemp(join(tmpdir(),'diary-restore-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=join(dir,'source.sqlite'),target=join(dir,'restored.sqlite');
  const db=new DatabaseSync(source);
  db.exec(readFileSync(new URL('./001.sql',import.meta.url),'utf8'));
  const {diaryStore}=await import('./state.mjs');
  const store=diaryStore(db);
  db.exec(`INSERT INTO accounts VALUES (1,'teacher','test','test'),(2,'student','test','test');
    INSERT INTO administrators VALUES(1);
    INSERT INTO sessions VALUES('test',2,9999999999);`);
  const admin={id:1},student={id:2,username:'student'};
  const data=store.read(student);
  data.state.profile.name='Проверка';
  store.write(student,data);
  const input={action:'create',name:'Игра'};
  assert.throws(()=>manage(db,student,input),{status:403});
  const [{id:game}]=manage(db,admin,input);
  const grant={action:'add',role:'organizer',game,username:student.username};
  assert.throws(()=>manage(db,admin,{...grant,role:'admin'}),{status:400});
  manage(db,admin,grant);
  const saved=await snapshot(source,dir);
  manage(db,admin,{...grant,action:'remove'});
  assert.equal(permissions(db,2).organized.length,0);
  db.close();
  await snapshot(saved,dir,target);
  await assert.rejects(snapshot(saved,dir,target),{code:'EEXIST'});
  const restored=new DatabaseSync(target);
  assert.equal(permissions(restored,2).organized[0].id,game);
  assert.equal(diaryStore(restored).read(student).state.profile.name,'Проверка');
  assert.equal(restored.prepare('SELECT * FROM sessions').get(),undefined);
  restored.close();
});
