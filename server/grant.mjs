import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const [role,username,id,name] = process.argv.slice(2);
const db = new DatabaseSync(process.env.DIARY_DB || 'private-data/diary.sqlite',{open:true});
db.exec(readFileSync(new URL('./001.sql',import.meta.url),'utf8'));
const account = db.prepare('SELECT id FROM accounts WHERE username=?').get(username)?.id;
if (!account) throw Error('Сначала зарегистрируй аккаунт.');
if (role === 'admin') db.prepare('INSERT OR IGNORE INTO administrators VALUES (?)').run(account);
else if (role === 'remove-admin') db.prepare('DELETE FROM administrators WHERE account=?').run(account);
else {
  if (!/^[a-z0-9-]{1,60}$/.test(id || '') || !['participant','organizer','remove-organizer'].includes(role)) throw Error('Проверь роль и код игры.');
  if (role === 'remove-organizer') db.prepare("DELETE FROM membership WHERE account=? AND game_id=? AND role='organizer'").run(account,id);
  else {
    if (name) db.prepare('INSERT OR IGNORE INTO game VALUES (?,?)').run(id,name);
    db.prepare('INSERT OR IGNORE INTO membership VALUES (?,?,?)').run(account,id,role);
  }
}
db.close();
