// Item definitions, recipes and a weight-limited inventory.

export const ITEMS = {
  stick: {
    name: 'Хворост', icon: '🪵', weight: 0.35, stack: 30, kind: 'material',
    desc: 'Сухие ветки. Топливо для костра и основа для инструментов.',
  },
  fiber: {
    name: 'Волокна', icon: '🌾', weight: 0.08, stack: 40, kind: 'material',
    desc: 'Лубяные волокна из кустарника. Из них вьют верёвки и повязки.',
  },
  stone: {
    name: 'Камень', icon: '🪨', weight: 0.9, stack: 20, kind: 'material',
    desc: 'Окатанный речной камень. Идёт на инструменты и обкладку костра.',
  },
  flint: {
    name: 'Кремень', icon: '💎', weight: 0.25, stack: 8, kind: 'material',
    desc: 'Острый скол кремня. Высекает искру и режет не хуже ножа.',
  },
  berries: {
    name: 'Ягоды', icon: '🫐', weight: 0.1, stack: 20, kind: 'food',
    desc: 'Лесная ягода. Немного утоляет голод и жажду.', food: { hunger: 9, thirst: 4, health: 1 },
  },
  mushroom: {
    name: 'Гриб', icon: '🍄', weight: 0.12, stack: 20, kind: 'food',
    desc: 'Пахнет сыростью. Не все грибы в тайге съедобны.', food: { hunger: 12, thirst: 0, health: 0, poison: 0.28 },
  },
  meat_raw: {
    name: 'Сырое мясо', icon: '🥩', weight: 0.6, stack: 12, kind: 'food',
    desc: 'Свежая дичь. Сырым есть опасно — на огне мясо станет безопасным.', food: { hunger: 20, thirst: 0, health: 0, poison: 0.55, raw: true },
  },
  meat_cooked: {
    name: 'Жареное мясо', icon: '🍖', weight: 0.55, stack: 12, kind: 'food',
    desc: 'Горячее мясо с дымком. Лучшая еда в лесу.', food: { hunger: 46, thirst: -2, health: 5, warmth: 2 },
  },
  hide: {
    name: 'Шкура', icon: '🟫', weight: 0.5, stack: 10, kind: 'material',
    desc: 'Сырая шкура. Пригодится для фляги и укрытия.',
  },
  bandage: {
    name: 'Повязка', icon: '🩹', weight: 0.06, stack: 10, kind: 'medical',
    desc: 'Стерильная повязка из волокон. Останавливает кровотечение.', action: 'bandage',
  },
  waterskin: {
    name: 'Фляга', icon: '🧴', weight: 0.4, stack: 1, kind: 'water', unique: true,
    desc: 'Кожаная фляга. Наберите воды в реке и прокипятите её на костре.',
    action: 'drink',
  },
  knife: {
    name: 'Каменный нож', icon: '🔪', weight: 0.3, stack: 1, kind: 'tool', tool: 'knife', damage: 26, range: 2.0,
    desc: 'Острый скол. Разделывает туши, режет волокна, обороняет вблизи.',
  },
  axe: {
    name: 'Каменный топор', icon: '🪓', weight: 1.1, stack: 1, kind: 'tool', tool: 'axe', damage: 38, range: 2.2,
    desc: 'Тяжёлый и грубый, но валит сухостой и дробит кости.',
  },
  spear: {
    name: 'Копьё', icon: '🔱', weight: 1.4, stack: 1, kind: 'weapon', tool: 'spear', damage: 42, range: 3.0,
    desc: 'Длинное копьё с каменным наконечником. Держит волка на расстоянии.',
  },
  bow: {
    name: 'Лук', icon: '🏹', weight: 0.8, stack: 1, kind: 'weapon', tool: 'bow', damage: 55, range: 60,
    desc: 'Лук из можжевельника и жил. Требует стрел.',
  },
  arrow: {
    name: 'Стрела', icon: '🪶', weight: 0.06, stack: 24, kind: 'ammo',
    desc: 'Стрела с кремнёвым наконечником.',
  },
  torch: {
    name: 'Факел', icon: '🕯', weight: 0.5, stack: 5, kind: 'tool', tool: 'torch', damage: 14, range: 1.8, light: true,
    desc: 'Смолистая ветка. Даёт свет и немного тепла, но быстро прогорает.',
  },
  campfire_kit: {
    name: 'Набор для костра', icon: '🔥', weight: 2.2, stack: 2, kind: 'build', action: 'place',
    desc: 'Обкладка из камней, хворост и трут. Установите на ровном месте, затем высеките искру кремнем.',
  },
  shelter_kit: {
    name: 'Каркас укрытия', icon: '⛺', weight: 3.4, stack: 1, kind: 'build', action: 'place',
    desc: 'Жерди и лапник. Укрытие для сна и защиты от ветра.',
  },
};

export const RECIPES = [
  { id: 'knife', result: { id: 'knife', count: 1 }, cost: { stone: 1, stick: 1, fiber: 2 }, time: 2 },
  { id: 'axe', result: { id: 'axe', count: 1 }, cost: { stone: 2, stick: 2, fiber: 3 }, tools: ['knife'], time: 3 },
  { id: 'spear', result: { id: 'spear', count: 1 }, cost: { stick: 2, stone: 1, fiber: 3 }, tools: ['knife'], time: 3 },
  { id: 'bow', result: { id: 'bow', count: 1 }, cost: { stick: 3, fiber: 5 }, tools: ['knife'], time: 4 },
  { id: 'arrow', result: { id: 'arrow', count: 3 }, cost: { stick: 1, stone: 1, fiber: 1 }, tools: ['knife'], time: 1 },
  { id: 'bandage', result: { id: 'bandage', count: 1 }, cost: { fiber: 3 }, time: 1 },
  { id: 'torch', result: { id: 'torch', count: 1 }, cost: { stick: 2, fiber: 2 }, time: 1 },
  { id: 'campfire_kit', result: { id: 'campfire_kit', count: 1 }, cost: { stick: 4, stone: 6, fiber: 3 }, time: 3 },
  { id: 'shelter_kit', result: { id: 'shelter_kit', count: 1 }, cost: { stick: 12, fiber: 10, hide: 2 }, time: 6 },
  { id: 'waterskin', result: { id: 'waterskin', count: 1 }, cost: { hide: 2, fiber: 3 }, tools: ['knife'], time: 3 },
];

export class Inventory {
  constructor(maxWeight = 26) {
    this.slots = [];
    this.maxWeight = maxWeight;
    this.equipped = null;
    this.listeners = new Set();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach((fn) => fn(this)); }

  weight() {
    return this.slots.reduce((sum, s) => sum + (ITEMS[s.id]?.weight || 0) * s.count, 0);
  }

  count(id) {
    return this.slots.reduce((n, s) => n + (s.id === id ? s.count : 0), 0);
  }

  has(id, n = 1) { return this.count(id) >= n; }

  add(id, count = 1, state = null) {
    const def = ITEMS[id];
    if (!def) return false;
    if (this.weight() + def.weight * count > this.maxWeight + 0.001) return false;
    if (def.unique || state) {
      for (let i = 0; i < count; i++) {
        this.slots.push({ id, count: 1, state: state || {} });
      }
      this.emit();
      return true;
    }
    let remaining = count;
    for (const slot of this.slots) {
      if (slot.id !== id) continue;
      const room = def.stack - slot.count;
      if (room <= 0) continue;
      const take = Math.min(room, remaining);
      slot.count += take;
      remaining -= take;
      if (remaining <= 0) break;
    }
    while (remaining > 0) {
      const take = Math.min(def.stack, remaining);
      this.slots.push({ id, count: take });
      remaining -= take;
    }
    this.emit();
    return true;
  }

  remove(id, count = 1) {
    let remaining = count;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.slots[i];
      if (slot.id !== id) continue;
      const take = Math.min(slot.count, remaining);
      slot.count -= take;
      remaining -= take;
      if (slot.count <= 0) {
        if (this.equipped === slot) this.equipped = null;
        this.slots.splice(i, 1);
      }
    }
    this.emit();
    return remaining === 0;
  }

  removeSlot(slot) {
    const i = this.slots.indexOf(slot);
    if (i < 0) return;
    if (this.equipped === slot) this.equipped = null;
    this.slots.splice(i, 1);
    this.emit();
  }

  equippedSlot() {
    if (this.equipped && this.slots.includes(this.equipped)) return this.equipped;
    return null;
  }

  equippedId() {
    return this.equippedSlot()?.id || null;
  }

  equip(slot) {
    if (!slot) { this.equipped = null; this.emit(); return; }
    const def = ITEMS[slot.id];
    if (!def || !['tool', 'weapon'].includes(def.kind)) return;
    this.equipped = this.equipped === slot ? null : slot;
    this.emit();
  }

  hasTool(tool) {
    return this.slots.some((s) => ITEMS[s.id]?.tool === tool);
  }

  canCraft(recipe) {
    for (const [id, n] of Object.entries(recipe.cost)) if (this.count(id) < n) return false;
    if (recipe.tools) for (const t of recipe.tools) if (!this.hasTool(t)) return false;
    return true;
  }

  craft(recipe) {
    if (!this.canCraft(recipe)) return false;
    for (const [id, n] of Object.entries(recipe.cost)) this.remove(id, n);
    this.add(recipe.result.id, recipe.result.count, recipe.result.id === 'waterskin' ? { water: 0, clean: false } : null);
    return true;
  }

  findSlot(id) { return this.slots.find((s) => s.id === id) || null; }

  describe() {
    return this.slots.map((s) => `${ITEMS[s.id].name}×${s.count}`).join(', ');
  }
}
