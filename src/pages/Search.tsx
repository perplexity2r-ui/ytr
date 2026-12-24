import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { searchAnime, popularQueries } from '../lib/search';
import { titlesWord } from '../lib/format';
import { PosterCard } from '../components/PosterCard';
import { ChevronLeftIcon, CloseIcon, SearchIcon, SparkIcon } from '../components/Icons';
import { trending } from '../data/catalog';

export function Search() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [query, setQuery] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setParams(initial ? { q: initial } : {}, { replace: true });
  }, [initial, setParams]);

  const results = useMemo(() => searchAnime({ q: query, sort: 'popular' }), [query]);

  return (
    <div className="pad" style={{ paddingTop: 0 }}>
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          padding: 'calc(var(--safe-top) + 12px) 0 12px',
          background: 'linear-gradient(180deg, rgba(7,6,13,.98) 60%, rgba(7,6,13,.6) 85%, transparent)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <button className="icon-btn" aria-label="Назад" onClick={() => navigate(-1)}>
          <ChevronLeftIcon width={19} height={19} />
        </button>
        <div className="searchbar" style={{ margin: 0, flex: 1 }}>
          <SearchIcon />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Что посмотрим?"
            inputMode="search"
            enterKeyHint="search"
          />
          {query && (
            <button className="searchbar__clear" aria-label="Очистить" onClick={() => setQuery('')}>
              <CloseIcon width={13} height={13} />
            </button>
          )}
        </div>
      </div>

      {!query && (
        <>
          <div className="chips chips--wrap" style={{ padding: 0, marginBottom: 18 }}>
            {popularQueries.map((item) => (
              <button key={item} className="chip" onClick={() => setQuery(item)}>
                {item}
              </button>
            ))}
          </div>

          <h2 className="section__title" style={{ marginBottom: 12 }}>
            <SparkIcon width={16} height={16} style={{ color: '#ffb03a' }} /> В тренде
          </h2>
          <div className="grid" style={{ padding: 0 }}>
            {trending.slice(0, 9).map((anime) => (
              <PosterCard key={anime.slug} anime={anime} />
            ))}
          </div>
        </>
      )}

      {query && (
        <>
          <div className="resultCount" style={{ padding: '0 0 12px' }}>
            {results.length
              ? `${results.length} ${titlesWord(results.length)} по запросу «${query}»`
              : `По запросу «${query}» ничего нет`}
          </div>
          {results.length > 0 ? (
            <div className="grid" style={{ padding: 0 }}>
              {results.map((anime) => (
                <PosterCard key={anime.slug} anime={anime} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <div className="empty__icon">
                <SearchIcon />
              </div>
              <h3>Не нашли тайтл</h3>
              <p>Проверьте написание или поищите по жанру: «Фэнтези», «Сёнен», «Драма».</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
