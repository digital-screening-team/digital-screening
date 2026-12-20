'use strict';

const $ = id => document.getElementById(id);
const auth = $('auth-form');
const measurement = $('measurement');
const status = $('status');
const labels = {
  login: ['Войти в дневник.', 'дневник.', 'Войти ↗'],
  register: ['Начать свою историю.', 'историю.', 'Создать аккаунт ↗'],
  recover: ['Вернуться в дневник.', 'дневник.', 'Заменить пароль ↗'],
};
let mode = 'login';
let pendingMeasurement = null;
let username = '';

for (let level = 0; level <= 10; level++) {
  const label = document.createElement('label');
  label.className = 'level';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'level';
  input.value = level;
  input.required = true;
  input.setAttribute('aria-label', `${level} из 10`);
  label.append(String(level), input);
  $('measurement-scale').append(label);
}

const dateDay = new Intl.DateTimeFormat('ru', { day: 'numeric' });
const dateMonth = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const dateTime = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function recordRow(row) {
  const date = new Date(row.createdAt);
  const item = document.createElement('div');
  item.className = 'record-card';
  item.setAttribute('role', 'listitem');
  const stamp = document.createElement('time');
  stamp.className = 'record-date';
  stamp.dateTime = row.createdAt;
  const day = document.createElement('strong');
  day.textContent = dateDay.format(date);
  const month = document.createElement('span');
  month.textContent = dateMonth.formatToParts(date).find(part => part.type === 'month').value;
  stamp.append(day, month);
  const content = document.createElement('div');
  content.className = 'content';
  const context = document.createElement('p');
  context.className = 'record-meta';
  context.textContent = 'Для себя';
  const heading = document.createElement('h3');
  heading.textContent = 'Короткий замер';
  const time = document.createElement('p');
  time.className = 'record-feelings';
  time.textContent = dateTime.format(date);
  content.append(context, heading, time);
  const rating = document.createElement('div');
  rating.className = 'record-rating';
  const score = document.createElement('strong');
  score.textContent = row.level;
  const caption = document.createElement('small');
  caption.textContent = 'волнение / 10';
  rating.append(score, caption);
  item.append(stamp, content, rating);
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
  $('sidebar').hidden = true;
  $('mobile-nav').hidden = true;
  auth.before(status);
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
  $('sidebar').hidden = false;
  $('mobile-nav').hidden = false;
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
  const [title, accent, submit] = labels[mode];
  const word = document.createElement('span');
  word.textContent = accent;
  $('auth-title').replaceChildren(title.slice(0, -accent.length), word);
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
    const level = Number(new FormData(measurement).get('level'));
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
