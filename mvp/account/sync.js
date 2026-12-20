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
    let { username, revision, state } = await response.json();
    async function flush() {
      if (busy) return;
      busy = true;
      retry.hidden = true;
      status.textContent = 'Сохраняю…';
      try {
        while (pending) {
          const snapshot = pending;
          const result = await post('/api/diary', JSON.stringify({ username, revision, state:snapshot }));
          const data = await result.json();
          if (!result.ok) throw Error(data.error || 'Ошибка сохранения');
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
    window.diaryAccount = { state, save(value) { pending = structuredClone(value); flush(); } };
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
