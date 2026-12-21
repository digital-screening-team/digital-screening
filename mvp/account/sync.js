(async () => {
  const status = document.querySelector('#sync-status');
  const retry = document.querySelector('#retry');
  const logout = document.querySelector('#logout');
  let pending, busy = false;
  const post = (url, body) => fetch(url, {
    method:'POST', headers:{'Content-Type':'application/json'}, body
  });
  window.addEventListener('beforeunload', e => {
    if (pending) { e.preventDefault(); e.returnValue = true; }
  });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  logout.onclick = async () => {
    if (pending) { status.textContent = 'Дождись сохранения перед выходом'; return; }
    document.querySelector('.app-layout').inert = true;
    try {
      const result = await post('/api/logout','{}');
      if (!result.ok && result.status !== 401) throw Error();
      location.replace('/account/');
    } catch {
      document.querySelector('.app-layout').inert = false;
      status.textContent = 'Ошибка выхода. Попробуй ещё раз.';
    }
  };
  try {
    const response = await fetch('/api/diary');
    if (response.status === 401) return location.replace('/account/');
    if (!response.ok) throw Error();
    let { username, revision, state, rights } = await response.json();
    let base = structuredClone(state);
    const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    // Compare each changed record to the version originally opened on this device.
    function merge(previous, local, remote) {
      let choice;
      function choose(a,b,c) {
        if (same(a,b)) return c;
        if (same(a,c) || same(b,c)) return b;
        choice ??= confirm('Оба устройства изменили одни и те же данные. ОК — оставить свои спорные изменения, Отмена — принять их с сервера. Независимые записи сохранятся.');
        return choice ? b : c;
      }
      const merged = {...remote};
      for (const key of new Set([...Object.keys(previous),...Object.keys(local)])) {
        if (key !== 'entries') merged[key] = choose(previous[key],local[key],remote[key]);
      }
      const [old,mine,theirs] = [previous,local,remote].map(s=>new Map(s.entries.map(e=>[e.id,e])));
      merged.entries = [...new Set([...mine.keys(),...theirs.keys()])]
        .map(id=>choose(old.get(id),mine.get(id),theirs.get(id))).filter(Boolean)
        .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
      return merged;
    }
    function reportButton(label, game) {
      const button = document.createElement('button');
      button.textContent = label;
      logout.before(button);
      button.onclick = async () => {
        const panel = document.querySelector('#modal-content');
        panel.replaceChildren();
        const close = document.createElement('button');
        close.className = 'button secondary';
        close.textContent = 'Закрыть';
        close.onclick = () => document.querySelector('#modal').close();
        panel.append(close);
        const line = (parent, text, tag='p') => {
          const el = document.createElement(tag);
          el.textContent = text;
          parent.append(el);
          return el;
        };
        line(panel,label,'h2');
        const dialog = document.querySelector('#modal');
        dialog.setAttribute('aria-label', label);
        dialog.showModal();
        try {
          const res = await fetch('/api/report'+(game?'?game='+encodeURIComponent(game):''));
          if (!res.ok) throw Error();
          const users = await res.json();
          if (!users.length) line(panel,'Участников пока нет.');
          for (const user of users) {
            const section = document.createElement('details');
            panel.append(section);
            const entries = user.state?.entries ?? user.entries;
            line(section,user.username+' · Записей: '+entries.length,'summary');
            line(section,'Итог IUS: '+(user.state?.iusResults[0]?.total ?? user.iusTotal ?? 'нет'));
            for (const entry of entries) {
              line(section,entry.title,'h3');
              line(section,new Date(entry.createdAt).toLocaleString('ru-RU'));
              for (const [k,v] of Object.entries({Игра:entry.game,Этап:entry.stage,Волнение:entry.anxiety,Понятность:entry.uncertainty,Чувства:entry.feelings.join(', '),Другое:entry.otherFeeling,Мысли:entry.thoughts,Тело:entry.body,Действия:entry.action}))
                if (v || v===0) line(section,k+': '+v);
              for (const note of entry.followups) line(section,'После: '+(note.note||'')+' · '+(note.after??'—')+' '+(note.practiceId||''));
            }
            if (user.state) {
              const more = document.createElement('details');
              section.append(more);
              line(more,'Все данные дневника, включая ответы и калибровку','summary');
              const pre = line(more,JSON.stringify(user.state,null,2),'pre');
              pre.style.whiteSpace='pre-wrap';
            }
          }
        } catch { line(panel,'Не удалось получить данные. Проверь доступ.'); }
      };
    }
    if (rights.admin) window.setupGameManager(logout);
    if (rights.admin) reportButton('Администратор');
    for (const game of rights.organized) reportButton('Организатор · '+game.name,game.id);

    async function flush() {
      if (busy) return;
      busy = true;
      retry.hidden = true;
      status.textContent = 'Сохраняю…';
      try {
        let retries = 0;
        while (pending) {
          const snapshot = pending;
          const result = await post('/api/diary', JSON.stringify({ username, revision, state:snapshot }));
          const data = await result.json();
          if (result.status === 409 && retries++ < 4) {
            const fresh = await fetch('/api/diary');
            if (!fresh.ok) throw Error('Проверь вход.');
            const latest = await fresh.json();
            if (latest.username !== username || latest.revision === revision) throw Error(data.error);
            pending = merge(base,pending,latest.state);
            window.diaryAccount.replace(structuredClone(pending));
            base = latest.state;
            revision = latest.revision;
            continue;
          }
          if (!result.ok) throw Error(data.error || 'Ошибка сохранения');
          base = snapshot;
          retries = 0;
          revision = data.revision;
          if (snapshot === pending) pending = null;
        }
        status.textContent = 'Сохранено';
      } catch (error) {
        status.textContent = 'Не сохранено. ' + error.message;
        retry.hidden = false;
      } finally { busy = false; }
    }
    retry.onclick = flush;
    window.diaryAccount = { state, games:rights.games, save(value) { pending = structuredClone(value); flush(); } };
    const script = document.createElement('script');
    script.src = 'app.js';
    script.onerror = () => { status.textContent = 'Обнови страницу'; };
    status.textContent = username;
    document.body.append(script);
  } catch {
    status.textContent = 'Не удалось открыть дневник';
    retry.hidden = false;
    retry.onclick = () => location.reload();
  }
})();
