import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { catalog, genreList, kindList, type AnimeKind } from '../data/catalog';
import { searchAnime, type SortKey } from '../lib/search';
import { titlesWord } from '../lib/format';
import { PosterCard } from '../components/PosterCard';
import { CloseIcon, SearchIcon } from '../components/Icons';
import { haptic } from '../lib/storage';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'popular', label: 'По популярности' },
  { key: 'score', label: 'По рейтингу' },
  { key: 'new', label: 'Сначала новые' },
  { key: 'title', label: 'По алфавиту' },
];

const years = Array.from(new Set(catalog.map((item) => item.year))).sort((a, b) => b - a);

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const genre = params.get('genre') ?? '';
  const kind = (params.get('kind') as AnimeKind | null) ?? undefined;
  const yearParam = params.get('year');
  const year = yearParam ? Number(yearParam) : undefined;
  const sort = (params.get('sort') as SortKey | null) ?? 'popular';

  const [query, setQuery] = useState(q);

  useEffect(() => setQuery(q), [q]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (query === q) return;
      const next = new URLSearchParams(params);
      if (query) next.set('q', query);
      else next.delete('q');
      setParams(next, { replace: true });
    }, 220);
    return () => window.clearTimeout(id);
  }, [query, q, params, setParams]);

  const results = useMemo(
    () => searchAnime({ q, genre, kind, year, sort }),
    [q, genre, kind, year, sort],
  );

  const update = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    haptic(6);
  };

  return (
    <div className="pad" style={{ paddingTop: 6 }}>
      <h1 style={{ fontSize: 24, fontWeight: 850, letterSpacing: '-0.7px', padding: '0 0 12px' }}>
        Каталог
      </h1>

      <div className="searchbar" style={{ margin: '0 0 12px' }}>
        <SearchIcon />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Название, жанр или год"
          inputMode="search"
          enterKeyHint="search"
        />
        {query && (
          <button className="searchbar__clear" aria-label="Очистить" onClick={() => setQuery('')}>
            <CloseIcon width={13} height={13} />
          </button>
        )}
      </div>

      <div className="chips no-scrollbar" style={{ padding: '0 0 10px' }}>
        <button
          className={`chip${!genre ? ' chip--active' : ''}`}
          onClick={() => update('genre', undefined)}
        >
          Все жанры
        </button>
        {genreList.map((item) => (
          <button
            key={item}
            className={`chip${genre === item ? ' chip--active' : ''}`}
            onClick={() => update('genre', genre === item ? undefined : item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="chips no-scrollbar" style={{ padding: '0 0 12px' }}>
        <button
          className={`chip${!kind ? ' chip--active' : ''}`}
          onClick={() => update('kind', undefined)}
        >
          Всё
        </button>
        {kindList.map((item) => (
          <button
            key={item}
            className={`chip${kind === item ? ' chip--active' : ''}`}
            onClick={() => update('kind', kind === item ? undefined : item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="filters" style={{ padding: '0 0 12px' }}>
        <select
          className="select"
          value={sort}
          onChange={(event) => update('sort', event.target.value)}
          aria-label="Сортировка"
        >
          {SORTS.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={year ? String(year) : ''}
          onChange={(event) => update('year', event.target.value || undefined)}
          aria-label="Год"
        >
          <option value="">Любой год</option>
          {years.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div className="resultCount" style={{ padding: '0 0 12px' }}>
        Найдено {results.length} {titlesWord(results.length)}
      </div>

      {results.length === 0 ? (
        <div className="empty">
          <div className="empty__icon">
            <SearchIcon />
          </div>
          <h3>Ничего не нашлось</h3>
          <p>Попробуйте другой жанр или очистите фильтры — в каталоге {catalog.length} тайтлов.</p>
          <button
            className="btn btn--primary"
            onClick={() => {
              setQuery('');
              setParams(new URLSearchParams(), { replace: true });
            }}
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="grid" style={{ padding: 0 }}>
          {results.map((anime) => (
            <PosterCard key={anime.slug} anime={anime} />
          ))}
        </div>
      )}
    </div>
  );
}
