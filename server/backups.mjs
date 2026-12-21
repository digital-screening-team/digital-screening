import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,renameSync,readdirSync,unlinkSync,chmodSync,rmSync,linkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

export async function snapshot(source,dir,restoreTo) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const tmp=join(dir,randomUUID()+'.tmp');
  try {
    const db=new DatabaseSync(source,{readOnly:true});
    try { await backup(db,tmp); } finally {db.close();}
    chmodSync(tmp,0o600);
    const check=new DatabaseSync(tmp);
    try {
      check.prepare('SELECT owner FROM diaries LIMIT 1').get();
      if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' ||
        check.prepare('PRAGMA foreign_key_check').get()) throw Error('Копия повреждена');
      if(restoreTo) {
        check.exec('PRAGMA journal_mode=DELETE; DELETE FROM sessions;');
        check.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
      }
    } finally {check.close();}
    if(restoreTo) {
      linkSync(tmp,restoreTo);
      return;
    }
    const target=join(dir,'diary-'+Date.now()+'.sqlite');
    renameSync(tmp,target);
    const files=readdirSync(dir).filter(f=>/^diary-\d{13}\.sqlite$/.test(f)).sort();
    for(const f of files.slice(0,-14)) unlinkSync(join(dir,f));
    return target;
  } finally {rmSync(tmp,{force:true});}
}

export function schedule(source,dir) {
  let busy=false;
  async function run(){
    if(busy)return;
    busy=true;
    try{await snapshot(source,dir);}
    catch(e){console.error('Не удалось создать резервную копию',e.code);}
    finally{busy=false;}
  }
  function due(){
    const latest = readdirSync(dir).filter(f=>/^diary-\d{13}\.sqlite$/.test(f)).sort().at(-1);
    if (!latest || Date.now()-Number(latest.slice(6,-7))>=86400000) run();
  }
  mkdirSync(dir,{recursive:true,mode:0o700});
  due();
  setInterval(()=>{try{due();}catch(e){console.error('Проверь каталог копий',e.code);}},3600000).unref();
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const [, ,action,from,to]=process.argv;
  if(action==='restore' && from && to) await snapshot(from,resolve(to,'..'),to);
  else if(action==='save') console.log(await snapshot(process.env.DIARY_DB||'private-data/diary.sqlite',process.env.DIARY_BACKUPS||resolve(process.env.DIARY_DB||'private-data/diary.sqlite','..','backups')));
  else throw Error('Укажи save или restore <копия> <новый файл>');
}
