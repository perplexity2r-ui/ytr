import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalog, genreList, kindList, type Anime, type AnimeKind } from '../data/catalog';
import { searchAnime, type SortKey } from '../lib/search';
import { episodeLabelShort, scoreLabel, titlesWord } from '../lib/format';
import { PosterCard } from '../components/PosterCard';
import { SmartImage } from '../components/SmartImage';
import {
  CloseIcon,
  Grid2Icon,
  Grid3Icon,
  Grid4Icon,
  ListViewIcon,
  PlayIcon,
  SearchIcon,
  StarIcon,
} from '../components/Icons';
import { haptic, useSettings, type CatalogView } from '../lib/storage';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'popular', label: 'По популярности' },
  { key: 'score', label: 'По рейтингу' },
  { key: 'new', label: 'Сначала новые' },
  { key: 'title', label: 'По алфавиту' },
];

const VIEWS: { key: Exclude<CatalogView, 'auto'>; label: string; icon: typeof Grid3Icon }[] = [
  { key: '2', label: 'Крупно · 2 в ряд', icon: Grid2Icon },
  { key: '3', label: '3 в ряд', icon: Grid3Icon },
  { key: '4', label: '4 в ряд', icon: Grid4Icon },
  { key: 'list', label: 'Списком', icon: ListViewIcon },
];

const years = Array.from(new Set(catalog.map((item) => item.year))).sort((a, b) => b - a);

/** Ширина окна: на большом экране каталог удобнее в 4 колонки */
function useWideLayout() {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 700px)').matches,
  );
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 700px)');
    const onChange = () => setWide(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return wide;
}

function ListRow({ anime }: { anime: Anime }) {
  const score = scoreLabel(anime.score);
  const lastEpisode = Math.max(1, anime.episodesOut ?? anime.episodesTotal ?? 1);

  return (
    <div className="listItem">
      <Link className="listItem__main" to={`/anime/${anime.slug}`} onClick={() => haptic(6)}>
        <div className="listItem__thumb">
          <SmartImage src={anime.poster} alt={anime.title} title={anime.title} showInitials />
        </div>
        <div className="listItem__body">
          <div className="listItem__title">{anime.title}</div>
          <div className="listItem__meta">
            {score && (
              <span className="scoreBadge">
                <StarIcon width={10} height={10} /> {score}
              </span>
            )}
            <span>
              {anime.kind} · {anime.year}
            </span>
            {anime.episodesOut ? <span>· {episodeLabelShort(anime.episodesOut)}</span> : null}
          </div>
        </div>
      </Link>
      <Link
        className="btn btn--primary btn--sm listItem__play"
        to={`/watch/${anime.slug}/${lastEpisode}`}
        aria-label={`Смотреть ${anime.title}`}
        onClick={() => haptic(8)}
      >
        <PlayIcon width={13} height={13} />
        <span className="listItem__playText">Смотреть</span>
      </Link>
    </div>
  );
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const { settings, update } = useSettings();
  const wide = useWideLayout();

  const q = params.get('q') ?? '';
  const genre = params.get('genre') ?? '';
  const kind = (params.get('kind') as AnimeKind | null) ?? undefined;
  const yearParam = params.get('year');
  const year = yearParam ? Number(yearParam) : undefined;
  const sort = (params.get('sort') as SortKey | null) ?? 'popular';

  const [query, setQuery] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const view: Exclude<CatalogView, 'auto'> =
    settings.catalogView === 'auto' ? (wide ? '4' : '3') : settings.catalogView;

  useEffect(() => setQuery(q), [q]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (query === q) return;
      const next = new URLSearchParams(params);
      if (query) next.set('q', query);
      else next.delete('q');
      setParams(next, { replace: true });
    }, 200);
    return () => window.clearTimeout(id);
  }, [query, q, params, setParams]);

  const results = useMemo(
    () => searchAnime({ q, genre, kind, year, sort }),
    [q, genre, kind, year, sort],
  );

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    haptic(6);
  };

  const activeFilters = [genre, kind, year ? String(year) : ''].filter(Boolean).length;

  return (
    <div className="pad catalogPage">
      <div className="catalogHead">
        <div>
          <h1 className="pageTitle">Каталог</h1>
          <p className="pageSub">
            {results.length === catalog.length
              ? `${catalog.length} тайтлов`
              : `Найдено ${results.length} из ${catalog.length}`}
          </p>
        </div>

        <div className="viewSwitch" role="group" aria-label="Вид каталога">
          {VIEWS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`viewSwitch__btn${view === key ? ' viewSwitch__btn--active' : ''}`}
              aria-label={label}
              title={label}
              onClick={() => {
                update({ catalogView: key });
                haptic(8);
              }}
            >
              <Icon width={17} height={17} />
            </button>
          ))}
        </div>
      </div>

      <div className="catalogTools">
        <div className="searchbar">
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

        <div className="chips no-scrollbar catalogChips">
          <button
            className={`chip${!genre ? ' chip--active' : ''}`}
            onClick={() => setParam('genre', undefined)}
          >
            Все жанры
          </button>
          {genreList.map((item) => (
            <button
              key={item}
              className={`chip${genre === item ? ' chip--active' : ''}`}
              onClick={() => setParam('genre', genre === item ? undefined : item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="catalogTools__row">
          <button
            className={`chip chip--filters${filtersOpen || activeFilters ? ' chip--active' : ''}`}
            onClick={() => setFiltersOpen((value) => !value)}
          >
            Фильтры{activeFilters > 0 ? ` · ${activeFilters}` : ''}
          </button>

          <select
            className="select genreSelect"
            value={genre}
            onChange={(event) => setParam('genre', event.target.value || undefined)}
            aria-label="Жанр"
          >
            <option value="">Все жанры</option>
            {genreList.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={sort}
            onChange={(event) => setParam('sort', event.target.value)}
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
            onChange={(event) => setParam('year', event.target.value || undefined)}
            aria-label="Год"
          >
            <option value="">Любой год</option>
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          {(genre || kind || year || q) && (
            <button
              className="chip chip--reset"
              onClick={() => {
                setQuery('');
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              <CloseIcon width={12} height={12} /> Сбросить
            </button>
          )}
        </div>

        {filtersOpen && (
          <div className="chips chips--wrap catalogKinds">
            <button
              className={`chip${!kind ? ' chip--active' : ''}`}
              onClick={() => setParam('kind', undefined)}
            >
              Всё
            </button>
            {kindList.map((item) => (
              <button
                key={item}
                className={`chip${kind === item ? ' chip--active' : ''}`}
                onClick={() => setParam('kind', kind === item ? undefined : item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}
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
      ) : view === 'list' ? (
        <div className="catalogList">
          {results.map((anime) => (
            <ListRow key={anime.slug} anime={anime} />
          ))}
        </div>
      ) : (
        <div className={`grid grid--${view}`}>
          {results.map((anime) => (
            <PosterCard key={anime.slug} anime={anime} />
          ))}
        </div>
      )}

      <div className="resultCount">
        {results.length} {titlesWord(results.length)}
      </div>
    </div>
  );
}
