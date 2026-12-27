import { clamp } from '../utils/noise.js';
import { ITEMS } from './items.js';

export class Vitals {
  constructor(rng = Math.random) {
    this.health = 100;
    this.hunger = 88;
    this.thirst = 82;
    this.stamina = 100;
    this.temp = 37.0;
    this.fatigue = 6;
    this.wetness = 0;
    this.bleeding = 0;
    this.sickness = 0;
    this.poison = 0;
    this.dead = false;
    this.deathCause = '';
    this.rng = rng;
    this.stats = { start: performance.now(), distance: 0, eaten: 0, fires: 0, kills: 0 };
    this._heart = 0;
    this._shiver = 0;
  }

  get alive() { return !this.dead; }

  speedFactor() {
    let f = 1;
    f -= (this.fatigue / 100) * 0.22;
    if (this.health < 40) f -= (1 - this.health / 40) * 0.22;
    if (this.temp < 35.5) f -= (35.5 - this.temp) * 0.06;
    if (this.thirst < 15) f -= 0.08;
    if (this.hunger < 15) f -= 0.08;
    return clamp(f, 0.42, 1.05);
  }

  maxStaminaFactor() {
    let f = 1 - (this.fatigue / 100) * 0.45;
    if (this.hunger < 20) f -= 0.2;
    return clamp(f, 0.35, 1);
  }

  canSprint() {
    return this.stamina > 4 && this.fatigue < 96 && this.temp > 33.5;
  }

  useStamina(amount) {
    this.stamina = clamp(this.stamina - amount, 0, 100);
  }

  regainStamina(amount) {
    const max = 100 * this.maxStaminaFactor();
    this.stamina = clamp(this.stamina + amount, 0, Math.max(max, 5));
  }

  damage(amount, cause = 'Травма') {
    if (this.dead) return;
    this.health = clamp(this.health - amount, 0, 100);
    if (this.health <= 0) this.die(cause);
  }

  die(cause) {
    if (this.dead) return;
    this.dead = true;
    this.deathCause = cause;
    this.health = 0;
  }

  addBleeding(level = 0.6) {
    this.bleeding = clamp(this.bleeding + level, 0, 3);
  }

  consume(slot) {
    const def = ITEMS[slot.id];
    if (!def) return null;
    if (def.kind === 'food') {
      const f = def.food || {};
      this.hunger = clamp(this.hunger + (f.hunger || 0), 0, 100);
      this.thirst = clamp(this.thirst + (f.thirst || 0), 0, 100);
      this.health = clamp(this.health + (f.health || 0), 0, 100);
      if (f.warmth) this.temp = clamp(this.temp + f.warmth * 0.25, 30, 39);
      this.stats.eaten++;
      let msg = `Вы съели: ${def.name}`;
      let bad = false;
      if (f.poison && this.rng() < f.poison) {
        this.sicken(150);
        msg += '. Живот скрутило — похоже, несвежее.';
        bad = true;
      }
      return { ok: true, message: msg, bad };
    }
    if (slot.id === 'bandage') {
      if (this.bleeding <= 0.01) return { ok: false, message: 'Кровотечения нет.' };
      this.bleeding = 0;
      this.health = clamp(this.health + 5, 0, 100);
      return { ok: true, message: 'Повязка наложена, кровь остановлена.' };
    }
    if (slot.id === 'waterskin') {
      const st = slot.state || {};
      if (!st.water) return { ok: false, message: 'Фляга пуста. Наберите воды в реке.' };
      this.thirst = clamp(this.thirst + 46, 0, 100);
      st.water = 0;
      let msg = st.clean ? 'Вы выпили кипячёную воду.' : 'Вы выпили сырую воду из реки.';
      let bad = false;
      if (!st.clean && this.rng() < 0.42) {
        this.sicken(140);
        msg += ' В животе неприятно забурлило.';
        bad = true;
      }
      return { ok: true, message: msg, bad };
    }
    return { ok: false, message: 'Это нельзя съесть.' };
  }

  sicken(seconds) {
    this.sickness = Math.max(this.sickness, seconds);
  }

  update(dt, ctx) {
    if (this.dead) return;
    const sleep = ctx.sleeping;
    const night = ctx.night || 0;

    // ---- metabolism ----
    if (!sleep) {
      this.hunger = clamp(this.hunger - 0.072 * dt, 0, 100);
      this.thirst = clamp(this.thirst - 0.105 * dt, 0, 100);
      this.fatigue = clamp(this.fatigue + (0.052 + night * 0.014) * dt, 0, 100);
    } else {
      this.fatigue = clamp(this.fatigue - 1.7 * dt, 0, 100);
      this.hunger = clamp(this.hunger - 0.03 * dt, 0, 100);
      this.thirst = clamp(this.thirst - 0.045 * dt, 0, 100);
      this.health = clamp(this.health + 0.55 * dt, 0, 100);
    }

    // ---- wetness ----
    if (ctx.wetRate > 0) {
      this.wetness = clamp(this.wetness + ctx.wetRate * dt, 0, 100);
    } else {
      const dry = ctx.nearFire ? 4.5 : 0.22 + (1 - night) * 0.25;
      this.wetness = clamp(this.wetness - dry * dt, 0, 100);
    }

    // ---- body temperature ----
    const air = ctx.airTemp;
    const envWetCool = this.wetness * 0.075;
    if (sleep && ctx.sheltered) {
      this.temp += (36.6 - this.temp) * 0.05 * dt + 0.006 * dt;
    } else if (ctx.nearFire) {
      this.temp += (37.3 - this.temp) * 0.09 * dt + 0.012 * dt;
    } else {
      const env = air - envWetCool;
      let rate = (env - 36.9) * 0.00032 * (1 + this.wetness / 55);
      if (ctx.sprinting) rate += 0.0045;
      if (this.temp < 36) rate += 0.0035; // shivering
      if (this.sickness > 0) rate -= 0.004;
      if (sleep) rate -= 0.002;
      this.temp = clamp(this.temp + rate * dt, 29.5, 39.6);
    }

    // ---- cold / heat damage ----
    if (this.temp < 35.2) {
      const severity = 35.2 - this.temp;
      this.health = clamp(this.health - severity * (sleep ? 0.55 : 0.32) * dt, 0, 100);
      this._shiver = Math.min(1, this._shiver + dt);
    } else {
      this._shiver = Math.max(0, this._shiver - dt);
    }
    if (this.temp > 38.6) this.health = clamp(this.health - (this.temp - 38.6) * 0.2 * dt, 0, 100);

    // ---- hunger / thirst damage ----
    if (this.hunger <= 0.01) this.health = clamp(this.health - 0.34 * dt, 0, 100);
    if (this.thirst <= 0.01) this.health = clamp(this.health - 0.46 * dt, 0, 100);

    // ---- bleeding ----
    if (this.bleeding > 0) {
      this.health = clamp(this.health - this.bleeding * 0.42 * dt, 0, 100);
      if (this.bleeding > 1.6) this.health = clamp(this.health - (this.bleeding - 1.6) * 0.5 * dt, 0, 100);
      this.bleeding = Math.max(0, this.bleeding - 0.006 * dt);
    }

    // ---- sickness ----
    if (this.sickness > 0) {
      this.sickness = Math.max(0, this.sickness - dt);
      this.health = clamp(this.health - 0.055 * dt, 0, 100);
      this.hunger = clamp(this.hunger - 0.03 * dt, 0, 100);
      if (this.sickness < 1) this.sickness = 0;
    }

    // ---- natural recovery ----
    if (this.hunger > 55 && this.thirst > 55 && this.bleeding < 0.05 && this.sickness <= 0 && this.temp > 35.6 && !sleep) {
      this.health = clamp(this.health + 0.22 * dt, 0, 100);
    }

    // ---- stamina ----
    if (sleep) this.regainStamina(22 * dt);

    // ---- death ----
    if (this.health <= 0) {
      let cause = 'Истощение';
      if (this.temp < 34) cause = 'Переохлаждение';
      else if (this.thirst <= 0.5) cause = 'Обезвоживание';
      else if (this.hunger <= 0.5) cause = 'Голод';
      else if (this.bleeding > 0.2) cause = 'Кровопотеря';
      else if (this.sickness > 0) cause = 'Болезнь';
      this.die(cause);
    }
  }

  effects() {
    const list = [];
    if (this.bleeding > 0.05) list.push({ id: 'bleed', label: 'Кровотечение', bad: true });
    if (this.temp < 35.2) list.push({ id: 'cold', label: 'Переохлаждение', bad: true });
    else if (this.temp < 36.1) list.push({ id: 'chill', label: 'Озноб', bad: true });
    if (this.sickness > 0) list.push({ id: 'sick', label: 'Тошнота', bad: true });
    if (this.wetness > 35) list.push({ id: 'wet', label: 'Промок', bad: true });
    if (this.fatigue > 65) list.push({ id: 'tired', label: 'Усталость', bad: true });
    if (this.hunger < 25) list.push({ id: 'hungry', label: 'Голод', bad: true });
    if (this.thirst < 25) list.push({ id: 'thirsty', label: 'Жажда', bad: true });
    if (this.hunger > 75 && this.thirst > 75 && this.temp > 36 && this.health > 70) list.push({ id: 'ok', label: 'Нормально', bad: false });
    return list;
  }

  airTemperature(hour, nightFactor) {
    // diurnal swing, taiga valley
    const diurnal = Math.cos(((hour - 15) / 24) * Math.PI * 2);
    return 9.5 + diurnal * 10.5 - nightFactor * 2.5;
  }
}
