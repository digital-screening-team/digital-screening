window.setupGameManager = function(logout) {
  const button = document.createElement('button');
  button.textContent = 'Управление играми';
  logout.before(button);
  button.onclick = async () => {
    const modal = document.querySelector('#modal');
    const panel = document.querySelector('#modal-content');
    panel.innerHTML = `<div class="stack" id="game-admin">
      <div class="row between"><h2>Игры и доступ</h2><button class="button secondary" type="button">Закрыть</button></div>
      <form class="stack"><label class="field">Новая игра<input name="name" required maxlength="80" placeholder="Название игры"></label><button class="button">Создать игру</button></form>
      <p role="status">Загрузка…</p>
      <section hidden class="stack">
        <label class="field">Игра<select id="choose-game"></select></label>
        <form class="stack"><label class="field">Логин участника или организатора<input required name="username" autocomplete="off" maxlength="48"></label>
          <label class="field">Роль<select name="role"><option value="participant">Участник</option><option value="organizer">Организатор</option></select></label>
          <small>Организатор получит доступ к записям этой игры и итоговым баллам IUS её участников.</small>
          <button class="button">Добавить</button></form>
        <h3>Состав игры</h3><div class="stack" id="roster"></div>
      </section></div>`;
    const root = panel.firstElementChild;
    const [create, assign] = root.querySelectorAll('form');
    const select = root.querySelector('#choose-game');
    const status = root.querySelector('p');
    const roster = root.querySelector('#roster');
    root.querySelector('button').onclick = () => modal.close();
    modal.setAttribute('aria-label','Игры и доступ');
    modal.showModal();
    let games=[];
    function render() {
      roster.replaceChildren();
      const current = games.find(g=>g.id===select.value);
      if (!current?.members.length) roster.textContent='Здесь пока никого нет.';
      for (const {username,role} of current?.members || []) {
        const row=document.createElement('div');
        row.className='row between';
        row.textContent=username+' · '+(role==='organizer'?'Организатор':'Участник');
        const remove=document.createElement('button');
        remove.textContent='Убрать';
        remove.className='button secondary';
        remove.onclick=()=> {
          if (confirm('Убрать '+username+' из этой роли в игре «'+current.name+'»?')) update({action:'remove',username,role,game:current.id});
        };
        row.append(remove);
        roster.append(row);
      }
    }
    async function update(data) {
      const selected=select.value;
      root.inert=true;
      try {
        const res=await fetch('/api/games',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
        const list=await res.json();
        if (!res.ok) throw Error(list.error);
        games=list;
        select.replaceChildren(...games.map(g=>new Option(g.name,g.id)));
        if(data?.action==='create') select.value=games.find(g=>g.name===data.name.trim()).id;
        else if(selected) select.value=selected;
        root.querySelector('section').hidden=!games.length;
        status.textContent=data?'Готово. Чтобы увидеть новые права, обнови дневник.':'';
        create.reset();assign.reset();render();
      } catch(err) {status.textContent=err.message;}
      finally {root.inert=false;}
    }
    select.onchange=render;
    create.onsubmit=e=>{e.preventDefault();update({action:'create',name:create.elements.namedItem('name').value});};
    assign.onsubmit=e=>{e.preventDefault();update({action:'add',game:select.value,...Object.fromEntries(new FormData(assign))});};
    await update();
  };
};
