'use strict';

const $ = id => document.getElementById(id);
const auth = $('auth-form');
const measurement = $('measurement');
const status = $('status');
const labels = {
  login: ['Вход', 'Войти'],
  register: ['Регистрация', 'Создать аккаунт'],
  recover: ['Восстановление доступа', 'Заменить пароль'],
};
let mode = 'login';
let pendingMeasurement = null;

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
  $('account-name').textContent = '';
  $('recovery-code').value = '';
  $('recovery-card').hidden = true;
  measurement.reset();
  pendingMeasurement = null;
  $('auth').hidden = false;
}

async function refreshHistory() {
  const rows = await request('measurements');
  const items = rows.map(row => {
    const item = document.createElement('li');
    item.textContent = `${row.level} из 10 · ${new Date(row.createdAt).toLocaleString('ru')}`;
    return item;
  });
  $('history').replaceChildren(...items);
  $('empty-history').hidden = rows.length > 0;
}

async function showDiary(account) {
  $('auth').hidden = true;
  $('diary').hidden = false;
  $('account-name').textContent = account.username;
  if (account.recovery) {
    $('recovery-card').hidden = false;
    $('recovery-code').value = account.recovery;
  }
  await refreshHistory();
}

async function action(button, handler) {
  button.disabled = true;
  status.textContent = '';
  try {
    await handler();
  } catch (error) {
    if (error.status === 401 && !$('diary').hidden) showLogin();
    status.textContent = error instanceof TypeError ? 'Связь потерялась. Попробуй ещё раз.' : error.message;
  } finally {
    button.disabled = false;
  }
}

for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    const recovery = mode === 'recover';
    const [title, submit] = labels[mode];
    $('auth-title').textContent = title;
    $('auth-submit').textContent = submit;
    $('recovery-field').hidden = !recovery;
    auth.elements.recovery.required = recovery;
    auth.elements.password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('password-label').textContent = recovery ? 'Новый пароль' : 'Пароль';
  });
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
    pendingMeasurement ??= { id: crypto.randomUUID(), level, username: $('account-name').textContent };
    await request('measurements', pendingMeasurement);
    pendingMeasurement = null;
    measurement.reset();
    status.textContent = 'Замер сохранён.';
    await refreshHistory();
  });
});

$('logout').addEventListener('click', event => {
  void action(event.currentTarget, async () => {
    await request('logout', {});
    showLogin();
    status.textContent = 'Ты вышел из аккаунта.';
  });
});

window.addEventListener('pageshow', async () => {
  try {
    await showDiary(await request('me'));
  } catch (error) {
    showLogin();
    if (error.status !== 401) status.textContent = 'Сервер дневника недоступен. Обнови страницу.';
  }
});
