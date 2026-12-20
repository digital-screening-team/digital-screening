'use strict';

const $ = id => document.getElementById(id);
const auth = $('auth-form');
const measurement = $('measurement');
const status = $('status');
const labels = {
  login: ['Вход в дневник', 'Войти'],
  register: ['Создать аккаунт', 'Зарегистрироваться'],
  recover: ['Восстановить доступ', 'Заменить пароль'],
};
let mode = 'login';
let pendingMeasurement = null;
let username = '';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
});

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function recordRow(row) {
  const item = document.createElement('div');
  item.className = 'measurement-row';
  item.setAttribute('role', 'listitem');
  const stamp = document.createElement('time');
  stamp.dateTime = row.createdAt;
  stamp.textContent = dateFormat.format(new Date(row.createdAt));
  const score = document.createElement('span');
  score.className = 'score';
  const value = document.createElement('strong');
  value.textContent = row.level;
  const scale = document.createElement('small');
  scale.textContent = '/ 10';
  score.append(value, scale);
  item.append(stamp, score);
  return item;
}

async function request(path, data) {
  const options = data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  };
  const response = await fetch('/api/' + path, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

function showLogin() {
  $('diary').hidden = true;
  $('history').replaceChildren();
  username = '';
  $('account-name').textContent = '';
  $('account-actions').hidden = true;
  auth.prepend(status);
  $('recovery-code').value = '';
  $('recovery-card').hidden = true;
  measurement.reset();
  pendingMeasurement = null;
  setMode('login');
  $('auth').hidden = false;
}

async function refreshHistory() {
  const rows = await request('measurements');
  $('history').replaceChildren(...rows.map(recordRow));
  $('empty-history').hidden = rows.length > 0;
}

async function showDiary(account) {
  $('auth').hidden = true;
  $('diary').hidden = false;
  username = account.username;
  $('account-name').textContent = username[0].toUpperCase();
  $('account-name').setAttribute('aria-label', username);
  $('account-actions').hidden = false;
  measurement.append(status);
  if (account.recovery) {
    $('recovery-card').hidden = false;
    $('recovery-code').value = account.recovery;
  }
  await refreshHistory();
}

async function action(button, handler) {
  button.disabled = true;
  showStatus('');
  try {
    await handler();
  } catch (error) {
    if (error.status === 401 && !$('diary').hidden) showLogin();
    showStatus(error instanceof TypeError ? 'Связь потерялась. Попробуй ещё раз.' : error.message);
  } finally {
    button.disabled = false;
  }
}

function setMode(nextMode) {
  mode = nextMode;
  const recovery = mode === 'recover';
  const [title, submit] = labels[mode];
  $('auth-title').textContent = title;
  for (const action of document.querySelectorAll('[data-mode]')) {
    action.hidden = action.dataset.mode === mode;
  }
  $('auth-submit').textContent = submit;
  $('recovery-field').hidden = !recovery;
  auth.elements.recovery.required = recovery;
  auth.elements.password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('password-label').textContent = recovery ? 'Новый пароль' : 'Пароль';
}

for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => setMode(button.dataset.mode));
}

auth.addEventListener('submit', event => {
  event.preventDefault();
  void action($('auth-submit'), async () => {
    const account = await request(mode, Object.fromEntries(new FormData(auth)));
    auth.reset();
    await showDiary(account);
  });
});

measurement.addEventListener('submit', event => {
  event.preventDefault();
  void action(measurement.querySelector('button'), async () => {
    const level = measurement.elements.level.valueAsNumber;
    if (pendingMeasurement && pendingMeasurement.level !== level) {
      await request('measurements', pendingMeasurement);
      pendingMeasurement = null;
    }
    pendingMeasurement ??= { id: crypto.randomUUID(), level, username };
    await request('measurements', pendingMeasurement);
    pendingMeasurement = null;
    measurement.reset();
    showStatus('Замер сохранён.');
    await refreshHistory();
  });
});

$('logout').addEventListener('click', event => {
  void action(event.currentTarget, async () => {
    await request('logout', {});
    showLogin();
    showStatus('Ты вышел из аккаунта.');
  });
});

window.addEventListener('pageshow', async () => {
  try {
    await showDiary(await request('me'));
  } catch (error) {
    showLogin();
    if (error.status !== 401) showStatus('Сервер дневника недоступен. Обнови страницу.');
  }
});
