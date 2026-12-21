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
