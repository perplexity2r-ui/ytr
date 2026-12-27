import { ITEMS, RECIPES } from '../systems/items.js';

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor() {
    this.hud = $('#hud');
    this.panel = $('#panel');
    this.vitalEls = {};
    document.querySelectorAll('.vital').forEach((el) => {
      this.vitalEls[el.dataset.vital] = {
        root: el,
        fill: el.querySelector('.vital-fill'),
        ghost: el.querySelector('.vital-ghost'),
        val: el.querySelector('.vital-val'),
      };
    });
    this.statusEl = $('#status-effects');
    this.clockTime = $('#clock-time');
    this.clockDay = $('#clock-day');
    this.compassStrip = $('#compass-strip');
    this.hintEl = $('#hint');
    this.hintKey = $('#hint-key');
    this.hintText = $('#hint-text');
    this.notifEl = $('#notifications');
    this.subtitleEl = $('#subtitle');
    this.heldEl = $('#held-item');
    this.crosshair = $('#crosshair');
    this.damageV = $('#damage-vignette');
    this.coldV = $('#cold-vignette');
    this.lowhpV = $('#lowhp-vignette');
    this.wetV = $('#wet-overlay');
    this.objectiveText = document.querySelector('.objective-text');
    this.deathEl = $('#death');
    this.startEl = $('#start');
    this.loadingEl = $('#loading');
    this.pauseEl = $('#pause');

    this.invGrid = $('#inv-grid');
    this.invDetail = {
      name: $('#detail-name'), desc: $('#detail-desc'), actions: $('#detail-actions'),
    };
    this.weightEl = $('#panel-weight');
    this.craftList = $('#craft-list');
    this.craftDetail = {
      name: $('#craft-detail-name'), desc: $('#craft-detail-desc'),
      cost: $('#craft-cost'), btn: $('#craft-button'),
    };
    this.selectedSlot = null;
    this.selectedRecipe = null;
    this.slotsMeta = new WeakMap();
    this._buildCompass();
    this._subTimer = 0;
    this._damageTimer = 0;
    this._lastVitals = {};
    this._panelTab = 'inv';
    this.panelCallbacks = {};
  }

  _buildCompass() {
    const marks = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
    let html = '';
    for (let rep = 0; rep < 3; rep++) {
      for (let i = 0; i < 16; i++) {
        const label = i % 2 === 0 ? marks[i / 2] : '·';
        html += `<span style="width:40px;text-align:center;${i % 2 === 0 ? 'color:#e4ebd8;' : 'opacity:.45;'}">${label}</span>`;
      }
    }
    this.compassStrip.innerHTML = html;
    this.compassStrip.style.width = `${16 * 3 * 40}px`;
    this._compassReady = true;
  }

  showLoading(text, progress) {
    this.loadingEl.classList.remove('hidden');
    $('#loading-text').textContent = text;
    if (progress !== undefined) $('#loading-fill').style.width = `${Math.round(progress * 100)}%`;
  }

  hideLoading() { this.loadingEl.classList.add('hidden'); }

  setStartEnabled(enabled, label = 'НАЧАТЬ ВЫЖИВАНИЕ') {
    const btn = $('#start-btn');
    btn.disabled = !enabled;
    btn.textContent = label;
  }

  hideStart() { this.startEl.classList.add('hidden'); this.hud.classList.remove('hidden'); }

  showHUD() { this.hud.classList.remove('hidden'); }

  showPause(show) { this.pauseEl.classList.toggle('hidden', !show); }

  bindStart({ onStart, onQuality }) {
    document.querySelectorAll('.q-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.q-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        onQuality(b.dataset.q);
      });
    });
    $('#start-btn').addEventListener('click', onStart);
  }

  updateHUD(v, sky, yaw, held) {
    const set = (key, val, max, text, critical = false) => {
      const el = this.vitalEls[key];
      if (!el) return;
      const pct = Math.max(0, Math.min(100, (val / max) * 100));
      el.fill.style.width = `${pct}%`;
      if (el.ghost) el.ghost.style.width = `${pct}%`;
      el.val.textContent = text;
      el.root.classList.toggle('critical', critical);
    };
    set('health', v.health, 100, `${Math.round(v.health)}`, v.health < 28);
    set('hunger', v.hunger, 100, `${Math.round(v.hunger)}`, v.hunger < 18);
    set('thirst', v.thirst, 100, `${Math.round(v.thirst)}`, v.thirst < 18);
    set('warmth', Math.max(0, (v.temp - 28) / 12 * 100), 100, `${v.temp.toFixed(1)}°`, v.temp < 35.2);
    set('stamina', v.stamina, 100, `${Math.round(v.stamina)}`, v.stamina < 12);
    set('fatigue', v.fatigue, 100, `${Math.round(v.fatigue)}`, v.fatigue > 85);

    // status chips
    const fx = v.effects();
    const key = fx.map((f) => f.id).join(',');
    if (key !== this._lastVitals.fxKey) {
      this._lastVitals.fxKey = key;
      this.statusEl.innerHTML = fx.map((f) => `<div class="effect ${f.bad ? 'bad' : 'good'}">${f.label}</div>`).join('');
    }

    const hour = Math.floor(sky.hour);
    const min = Math.floor((sky.hour - hour) * 60);
    this.clockTime.textContent = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    this.clockDay.textContent = `День ${sky.day}`;

    // compass
    const heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
    const idx = (heading / 22.5);
    const px = 220 - idx * 40 - 16 * 40;
    this.compassStrip.style.transform = `translateX(${px}px)`;

    // vignettes
    this.coldV.style.opacity = v.temp < 36 ? `${Math.min(0.85, (36 - v.temp) * 0.25)}` : '0';
    this.lowhpV.style.opacity = v.health < 35 ? `${Math.min(0.9, (35 - v.health) / 35)}` : '0';
    this.wetV.style.opacity = v.wetness > 30 ? `${Math.min(0.5, (v.wetness - 30) / 140)}` : '0';
    this.damageV.style.opacity = `${this._damageTimer > 0 ? Math.min(0.9, this._damageTimer * 2.2) : 0}`;

    if (held) {
      const def = ITEMS[held];
      this.heldEl.innerHTML = def ? `В руке: <b>${def.name}</b>${def.kind === 'weapon' && held === 'bow' ? '' : ''}` : '';
    } else {
      this.heldEl.innerHTML = 'Руки пусты';
    }
  }

  tick(dt) {
    if (this._subTimer > 0) {
      this._subTimer -= dt;
      if (this._subTimer <= 0) this.subtitleEl.classList.remove('show');
    }
    if (this._damageTimer > 0) this._damageTimer -= dt;
  }

  flashDamage(amount = 0.15) {
    this._damageTimer = Math.max(this._damageTimer, Math.min(1.1, amount));
  }

  setHint(text, key = 'E') {
    if (!text) {
      this.hintEl.classList.remove('show');
      this._hintKey = null;
      return;
    }
    const sig = key + '|' + text;
    if (sig === this._hintKey) return;
    this._hintKey = sig;
    this.hintKey.textContent = key;
    this.hintText.innerHTML = text;
    this.hintEl.classList.add('show');
  }

  hideHint() { this.hintEl.classList.remove('show'); }

  setCrosshairVisible(visible) {
    this.crosshair.style.opacity = visible ? '0.7' : '0';
  }

  notify(text, type = '') {
    const el = document.createElement('div');
    el.className = `notify ${type}`;
    el.textContent = text;
    this.notifEl.appendChild(el);
    const total = this.notifEl.children.length;
    if (total > 5) this.notifEl.firstChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 500);
    }, 4200);
  }

  subtitle(text, seconds = 4.5) {
    this.subtitleEl.textContent = text;
    this.subtitleEl.classList.add('show');
    this._subTimer = seconds;
  }

  setObjective(text, done = false) {
    this.objectiveText.textContent = text;
    this.objectiveText.classList.toggle('done', done);
  }

  // ---------- inventory ----------
  openPanel(tab = 'inv', callbacks = {}) {
    this.panelCallbacks = callbacks;
    this.panel.classList.remove('hidden');
    this.setTab(tab);
    this.refreshInventory(callbacks.inventory);
    this.refreshCraft(callbacks.inventory);
  }

  closePanel() { this.panel.classList.add('hidden'); }

  setTab(tab) {
    this._panelTab = tab;
    $('#tab-inv').classList.toggle('active', tab === 'inv');
    $('#tab-craft').classList.toggle('active', tab === 'craft');
    $('#inv-view').classList.toggle('hidden', tab !== 'inv');
    $('#craft-view').classList.toggle('hidden', tab !== 'craft');
  }

  bindPanel({ onClose, onTab, onUse, onEquip, onDrop, onCraft, onSelectSlot, onSelectRecipe }) {
    $('#panel-close').addEventListener('click', onClose);
    $('#tab-inv').addEventListener('click', () => onTab('inv'));
    $('#tab-craft').addEventListener('click', () => onTab('craft'));
    this._onUse = onUse; this._onEquip = onEquip; this._onDrop = onDrop;
    this._onCraft = onCraft; this._onSelectSlot = onSelectSlot; this._onSelectRecipe = onSelectRecipe;
    this.craftDetail.btn.addEventListener('click', () => {
      if (this.selectedRecipe) this._onCraft(this.selectedRecipe);
    });
  }

  refreshInventory(inventory) {
    if (!inventory) return;
    this.invGrid.innerHTML = '';
    const slots = [...inventory.slots];
    const total = Math.max(20, Math.ceil(slots.length / 5) * 5);
    for (let i = 0; i < total; i++) {
      const slot = slots[i];
      const el = document.createElement('div');
      if (!slot) {
        el.className = 'slot empty';
        this.invGrid.appendChild(el);
        continue;
      }
      const def = ITEMS[slot.id];
      el.className = 'slot' + (this.selectedSlot === slot ? ' selected' : '');
      el.innerHTML = `
        <div class="slot-icon">${def.icon}</div>
        <div class="slot-name">${def.name}</div>
        ${slot.count > 1 ? `<div class="slot-count">${slot.count}</div>` : ''}
        ${inventory.equippedSlot() === slot ? '<div class="slot-equipped"></div>' : ''}
      `;
      el.addEventListener('click', () => {
        this.selectedSlot = slot;
        this._onSelectSlot?.(slot);
        this.refreshInventory(inventory);
        this.showSlotDetail(inventory, slot);
      });
      this.invGrid.appendChild(el);
    }
    this.weightEl.textContent = `${inventory.weight().toFixed(1)} / ${inventory.maxWeight} кг`;
    if (this.selectedSlot && !slots.includes(this.selectedSlot)) this.selectedSlot = null;
    if (this.selectedSlot) this.showSlotDetail(inventory, this.selectedSlot);
    else {
      this.invDetail.name.textContent = '—';
      this.invDetail.desc.textContent = 'Выберите предмет в рюкзаке.';
      this.invDetail.actions.innerHTML = '';
    }
  }

  showSlotDetail(inventory, slot) {
    const def = ITEMS[slot.id];
    if (!def) return;
    this.invDetail.name.textContent = def.name;
    let desc = def.desc;
    let extra = '';
    if (slot.id === 'waterskin') {
      const st = slot.state || {};
      const water = st.water || 0;
      extra = water ? (st.clean ? 'Вода: кипячёная · полная' : 'Вода: сырая из реки') : 'Фляга пуста';
    }
    if (def.kind === 'food' && def.food) {
      extra = `Голод +${def.food.hunger || 0}${def.food.thirst ? ` · Жажда +${def.food.thirst}` : ''}`;
    }
    this.invDetail.desc.innerHTML = `${desc}${extra ? `<br><br><span style="color:#c9b184">${extra}</span>` : ''}`;
    const actions = this.invDetail.actions;
    actions.innerHTML = '';
    const addBtn = (label, cls, fn, disabled = false) => {
      const b = document.createElement('button');
      b.className = `detail-btn ${cls}`;
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener('click', fn);
      actions.appendChild(b);
    };
    if (['food', 'medical', 'water'].includes(def.kind)) {
      const isWater = slot.id === 'waterskin';
      const empty = isWater && !(slot.state?.water);
      addBtn(isWater ? 'Выпить' : 'Использовать', '', () => this._onUse?.(slot), empty);
    }
    if (['tool', 'weapon'].includes(def.kind)) {
      const eq = inventory.equippedSlot() === slot;
      addBtn(eq ? 'Убрать из руки' : 'Взять в руку', '', () => this._onEquip?.(slot));
    }
    if (def.action === 'place') {
      addBtn('Установить', '', () => this._onUse?.(slot));
    }
    addBtn('Выбросить', 'danger', () => this._onDrop?.(slot));
  }

  refreshCraft(inventory) {
    if (!inventory) return;
    this.craftList.innerHTML = '';
    for (const recipe of RECIPES) {
      const def = ITEMS[recipe.result.id];
      const can = inventory.canCraft(recipe);
      const el = document.createElement('div');
      el.className = `recipe${can ? '' : ' locked'}${this.selectedRecipe === recipe ? ' selected' : ''}`;
      el.innerHTML = `
        <div class="recipe-icon">${def.icon}</div>
        <div class="recipe-meta">
          <div class="recipe-name">${def.name}${recipe.result.count > 1 ? ` ×${recipe.result.count}` : ''}</div>
          <div class="recipe-sub">${Object.entries(recipe.cost).map(([id, n]) => `${ITEMS[id].name} ${n}`).join(' · ')}</div>
        </div>`;
      el.addEventListener('click', () => {
        this.selectedRecipe = recipe;
        this._onSelectRecipe?.(recipe);
        this.refreshCraft(inventory);
      });
      this.craftList.appendChild(el);
    }
    this.showRecipeDetail(inventory, this.selectedRecipe);
  }

  showRecipeDetail(inventory, recipe) {
    const c = this.craftDetail;
    if (!recipe) {
      c.name.textContent = '—';
      c.desc.textContent = 'Выберите снаряжение для изготовления.';
      c.cost.innerHTML = '';
      c.btn.disabled = true;
      return;
    }
    const def = ITEMS[recipe.result.id];
    c.name.textContent = def.name;
    let desc = def.desc;
    if (recipe.tools) desc += `<br><br>Нужен инструмент: ${recipe.tools.map((t) => ITEMS[t].name).join(', ')}`;
    c.desc.innerHTML = desc;
    c.cost.innerHTML = Object.entries(recipe.cost).map(([id, need]) => {
      const have = inventory.count(id);
      const ok = have >= need;
      return `<div class="cost-row ${ok ? 'ok' : 'no'}"><span>${ITEMS[id].icon} ${ITEMS[id].name}</span><span>${have} / ${need}</span></div>`;
    }).join('');
    const can = inventory.canCraft(recipe);
    c.btn.disabled = !can;
    c.btn.textContent = can ? 'СОЗДАТЬ' : 'НЕ ХВАТАЕТ МАТЕРИАЛОВ';
  }

  showDeath(cause, stats) {
    this.deathEl.classList.remove('hidden');
    $('#death-title').textContent = cause;
    const texts = {
      'Переохлаждение': 'Холод забрал последние силы. Нужно было развести огонь раньше.',
      'Обезвоживание': 'Река была совсем рядом. Вы не дошли.',
      'Голод': 'Тайга не прощает пустых усилий.',
      'Кровопотеря': 'Раны оказались слишком глубокими.',
      'Волки': 'Стая окружила вас в темноте.',
      'Падение': 'Камни не прощают неосторожных шагов.',
      'Болезнь': 'Организм не справился.',
      'Истощение': 'Вы отдали лесу всё, что могли.',
    };
    $('#death-text').textContent = texts[cause] || 'Лес забрал ещё одного.';
    const hours = Math.floor(stats.time);
    const mins = Math.floor((stats.time - hours) * 60);
    $('#death-stats').innerHTML = [
      ['Прожито', `${hours} ч ${mins} мин`],
      ['Дней', `${stats.days}`],
      ['Пройдено', `${Math.round(stats.distance)} м`],
      ['Костров', `${stats.fires}`],
      ['Добыто мяса', `${stats.kills}`],
      ['Съедено', `${stats.eaten}`],
    ].map(([k, val]) => `<div>${k}<span>${val}</span></div>`).join('');
  }

  bindRespawn(fn) {
    $('#respawn-btn').addEventListener('click', fn);
  }

  hideDeath() { this.deathEl.classList.add('hidden'); }

  flashHit() {
    this.crosshair.classList.add('hit');
    setTimeout(() => this.crosshair.classList.remove('hit'), 120);
  }

  sleepFade(on, cb) {
    let el = document.getElementById('sleep-fade');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sleep-fade';
      el.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1.6s;pointer-events:none;z-index:25';
      document.getElementById('app').appendChild(el);
    }
    if (on) {
      el.style.opacity = '1';
      if (cb) setTimeout(cb, 1650);
    } else {
      el.style.opacity = '0';
    }
  }
}
