import { catalog, type Anime, type AnimeKind } from '../data/catalog';

export type SortKey = 'popular' | 'score' | 'new' | 'title';

export interface Filters {
  q?: string;
  genre?: string;
  kind?: AnimeKind;
  year?: number;
  sort?: SortKey;
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function matchesQuery(anime: Anime, query: string): boolean {
  const needle = normalize(query);
  if (!needle) return true;
  const haystack = normalize(
    [anime.title, anime.original ?? '', (anime.genres ?? []).join(' '), String(anime.year)].join(' '),
  );
  return needle.split(' ').every((part) => haystack.includes(part));
}

export function searchAnime(filters: Filters): Anime[] {
  const { q, genre, kind, year, sort = 'popular' } = filters;

  const result = catalog.filter((anime) => {
    if (genre && !(anime.genres ?? []).includes(genre)) return false;
    if (kind && anime.kind !== kind) return false;
    if (year && anime.year !== year) return false;
    if (q && !matchesQuery(anime, q)) return false;
    return true;
  });

  const popularity = (anime: Anime) =>
    (anime.score ?? 0) * 10 + (anime.episodesOut ?? 0) - (anime.status === 'announced' ? 15 : 0);

  switch (sort) {
    case 'score':
      return result.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    case 'new':
      return result.sort((a, b) => b.year - a.year || popularity(b) - popularity(a));
    case 'title':
      return result.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    default:
      return result.sort((a, b) => popularity(b) - popularity(a));
  }
}

/** Подсказки для пустого поиска */
export const popularQueries = ['Фрирен', 'Магическая битва', 'Блич', 'ДжоДжо', 'Фэнтези 2026'];
