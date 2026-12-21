const fields = ['id','kind','title','createdAt','context','gameId','game','stage','anxiety','uncertainty','feelings','otherFeeling','thoughts','body','action','followups'];
export function permissions(db,id) {
  const games = role => db.prepare('SELECT g.id,g.name FROM game g JOIN membership m ON g.id=m.game_id WHERE account=? AND role=?').all(id,role);
  return { games:games('participant'), organized:games('organizer'),
    admin:!!db.prepare('SELECT 1 FROM administrators WHERE account=?').get(id) };
}
export function report(db,diaries,account,game) {
  const rights = permissions(db,account.id);
  if (game ? !rights.organized.some(g=>g.id===game) : !rights.admin)
    throw Object.assign(Error('Нет доступа.'),{status:403});
  const users = game ? db.prepare("SELECT a.id,a.username FROM accounts a JOIN membership m ON a.id=m.account WHERE game_id=? AND role='participant'").all(game)
    : db.prepare('SELECT id,username FROM accounts').all();
  return users.map(user=>{
    const {state} = diaries.read(user);
    if (!game) return {username:user.username,state};
    return {username:user.username,iusTotal:state.iusResults[0]?.total??null,
      entries:state.entries.filter(e=>e.context==='game' && e.gameId===game)
        .map(e=>Object.fromEntries(fields.filter(k=>Object.hasOwn(e,k)).map(k=>[k,e[k]])))};
  });
}

export function manage(db,account,input) {
  function reject(status,message){ throw Object.assign(Error(message),{status}); }
  if (!permissions(db,account.id).admin) reject(403,'Только для администратора.');
  if (input) {
    const {action,game,role,username} = input;
    if (action==='create') {
      const name = typeof input.name==='string' && input.name.trim();
      if (!name || name.length>80) reject(400,'Укажи название до 80 символов.');
      if (db.prepare('SELECT 1 FROM game WHERE name=?').get(name)) reject(409,'Такая игра уже есть.');
      db.prepare('INSERT INTO game VALUES (?,?)').run(crypto.randomUUID(),name);
    } else {
      if (!['add','remove'].includes(action) || !['participant','organizer'].includes(role) ||
          typeof game!=='string' || typeof username!=='string') reject(400,'Проверь данные.');
      const user = db.prepare('SELECT id FROM accounts WHERE username=?').get(username.trim().toLowerCase());
      if (!user || !db.prepare('SELECT 1 FROM game WHERE id=?').get(game)) reject(404,'Проверь игру и логин.');
      if (action==='add') db.prepare('INSERT OR IGNORE INTO membership VALUES (?,?,?)').run(user.id,game,role);
      else db.prepare('DELETE FROM membership WHERE account=? AND game_id=? AND role=?').run(user.id,game,role);
    }
  }
  return db.prepare('SELECT id,name FROM game ORDER BY name').all().map(g=>({...g,
    members:db.prepare('SELECT username,role FROM accounts a JOIN membership m ON a.id=m.account WHERE game_id=? ORDER BY role,username').all(g.id)
  }));
}
