'use strict';

const $ = id => document.getElementById(id);
const auth = $('auth-form');

const status = $('status');
const labels = {
  login: ['Вход в дневник', 'Войти'],
  register: ['Создать аккаунт', 'Зарегистрироваться'],
  recover: ['Восстановить доступ', 'Заменить пароль'],
};
let mode = 'login';
function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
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
  $('recovery-code').value = '';
  $('recovery-card').hidden = true;
  $('auth').hidden = false;
}

function showDiary(account) {
  if (!account.recovery) return location.replace('/diary/');
  $('auth').hidden = true;
  $('recovery-card').hidden = false;
  $('recovery-code').value = account.recovery;
}

async function action(button, handler) {
  button.disabled = true;
  showStatus('');
  try {
    await handler();
  } catch (error) {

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
  $('who-sees').hidden = mode !== 'register';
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

window.addEventListener('pageshow', async () => {
  try {
    await showDiary(await request('me'));
  } catch (error) {
    showLogin();
    if (error.status !== 401) showStatus('Сервер дневника недоступен. Обнови страницу.');
  }
});
