import type { Anime, AnimeKind } from '../data/catalog';

export const SITE = 'https://ani-heart.com';

export function plural(count: number, forms: [string, string, string]): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export const episodesWord = (n: number) => plural(n, ['серия', 'серии', 'серий']);
export const titlesWord = (n: number) => plural(n, ['тайтл', 'тайтла', 'тайтлов']);
export const minutesWord = (n: number) => plural(n, ['минута', 'минуты', 'минут']);

export function scoreLabel(score?: number): string | null {
  if (!score) return null;
  return score.toFixed(2).replace(/0$/, '');
}

export function kindCaption(kind: AnimeKind, year: number): string {
  return `${kind} · ${year}`;
}

/** «5 из 26 серий» */
export function progressLabel(anime: Anime): string | null {
  if (!anime.episodesTotal) return null;
  const out = anime.episodesOut ?? anime.episodesTotal;
  return `${out} из ${anime.episodesTotal} ${episodesWord(anime.episodesTotal)}`;
}

export const animeUrl = (slug: string) => `${SITE}/anime/${slug}`;

export function watchUrl(slug: string, episode?: number): string {
  return episode ? `${SITE}/anime/${slug}/episode/${episode}` : `${SITE}/anime/${slug}/watch`;
}

export const catalogUrl = `${SITE}/catalog`;

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  });
}

export function initials(title: string): string {
  return title
    .replace(/[[(].*?[\])]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** Стабильный градиент-заглушка для постера, который не загрузился. */
export function fallbackGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return `linear-gradient(150deg, hsl(${hash} 70% 32%), hsl(${(hash + 48) % 360} 65% 16%))`;
}

/** «Серия 7» — компактная подпись под постером */
export const episodeLabelShort = (n: number) => `Серия ${n}`;

/** «10 серий» — сколько серий доступно у тайтла */
export function episodeTitle(anime: Anime): string {
  const count = anime.episodesOut ?? anime.episodesTotal;
  if (!count) return 'Онлайн';
  return `${count} ${episodesWord(count)}`;
}
