import { permissions } from './access.mjs';
import domain from '../mvp/domain.js';
import scoring from '../mvp/vendor/ius-scoring.js';
import { isDeepStrictEqual } from 'node:util';

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function diaryStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS diaries (
    owner INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL, content TEXT NOT NULL
  )`);
  const select = db.prepare('SELECT revision,content FROM diaries WHERE owner=?');
  function read({ id, username }) {
    const row = select.get(id);
    if (row) return { username, revision: row.revision, state: JSON.parse(row.content) };
    const state = domain.fresh();
    state.profile.name = username;
    state.onboarded = true;
    state.joinedGameIds = [];
    state.entries = db.prepare('SELECT * FROM measurements WHERE account_id=? ORDER BY created_at DESC')
      .all(id).map(m => domain.record({ ...domain.newDraft(), title:'Замер волнения',
        kind:'measurement', anxiety:m.level }, {}, 0, m.request_id, m.created_at));
    db.prepare('INSERT INTO diaries VALUES (?,0,?)').run(id, JSON.stringify(state));
    return { username, revision: 0, state };
  }

  function write(account, input) {
    const current = read(account);
    if (input.username !== account.username) reject(409, 'Аккаунт изменился.');
    const state = input.state;
    const previousGames = new Map(current.state.entries.filter(e=>e.context==='game').map(e=>[e.id,e.gameId]));
    const ids = permissions(db,account.id).games.map(g=>g.id);
    try {
      if (!domain.isState(state) || state.iusResults.length > 1 ||
          state.entries.some(e => (e.context === 'life' ? !!e.gameId : e.context !== 'game' || (!ids.includes(e.gameId) && previousGames.get(e.id)!==e.gameId)) ||
            (e.anxiety !== null && (!Number.isInteger(e.anxiety) || e.anxiety < 0 || e.anxiety > 10)))) throw Error();
      state.onboarded = true;
      state.persistent = false;
      state.joinedGameIds = ids;
      const result = state.iusResults[0];
      if (result) Object.assign(result, scoring.score(result.answers));
      if (state.calibrationCompletedAt && !Object.keys(state.anchors).length) throw Error();
    } catch {
      reject(400, 'Проверь данные дневника.');
    }
    const previous = current.state;
    if (isDeepStrictEqual(state, previous)) return { revision: current.revision };
    if (previous.iusResults.length && !isDeepStrictEqual(previous.iusResults, state.iusResults))
      reject(409, 'Результат IUS уже сохранён.');
    if (previous.calibrationCompletedAt && (state.calibrationCompletedAt !== previous.calibrationCompletedAt ||
        !isDeepStrictEqual(previous.anchors, state.anchors) || previous.anchorVersion !== state.anchorVersion))
      reject(409, 'Калибровка завершена.');
    const update = db.prepare('UPDATE diaries SET content=?,revision=revision+1 WHERE owner=? AND revision=?');
    if (!Number.isSafeInteger(input.revision) || !update.run(JSON.stringify(state),account.id,input.revision).changes)
      reject(409, 'На другом устройстве есть изменения. Сохрани копию и обнови страницу.');
    return { revision: input.revision + 1 };
  }
  return { read, write };
}
