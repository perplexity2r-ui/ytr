import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAnime, similarTo, statusLabel } from '../data/catalog';
import {
  animeUrl,
  episodeLabelShort,
  episodeTitle,
  progressLabel,
  scoreLabel,
  watchUrl,
} from '../lib/format';
import { haptic, useFavorites, useHistory } from '../lib/storage';
import { isNativeApp, openExternal, openSite } from '../lib/native';
import { SmartImage } from '../components/SmartImage';
import { PosterCard } from '../components/PosterCard';
import { Row, Section } from '../components/Section';
import {
  ChevronLeftIcon,
  ExternalIcon,
  HeartFilledIcon,
  HeartIcon,
  PlayIcon,
  ShareIcon,
  StarIcon,
} from '../components/Icons';

const TEASER_LENGTH = 280;

/** Короткий анонс описания: обрезаем по границе слова, без CSS-клампов. */
function teaser(text: string): string {
  if (text.length <= TEASER_LENGTH) return text;
  const cut = text.slice(0, TEASER_LENGTH);
  const safe = cut.slice(0, Math.max(cut.lastIndexOf(' '), cut.lastIndexOf(',')) + 1);
  return `${safe.trim().replace(/[,.;:]$/, '')}…`;
}

export function AnimePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const anime = slug ? getAnime(slug) : undefined;
  const [expanded, setExpanded] = useState(false);
  const [stuck, setStuck] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { isFavorite, toggle } = useFavorites();
  const { history } = useHistory();

  useEffect(() => {
    if (anime) document.title = `${anime.title} — Ani-Heart`;
    return () => {
      document.title = 'Ani-Heart — аниме в озвучке';
    };
  }, [anime]);

  // Компактная панель с названием и кнопкой «Смотреть» при прокрутке
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), {
      rootMargin: '-4px 0px 0px 0px',
      threshold: 0,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [anime]);

  if (!anime) {
    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <h3>Тайтл не найден</h3>
        <p>Возможно, он ещё не попал в офлайн-каталог приложения.</p>
        <button className="btn btn--primary" onClick={() => navigate('/catalog')}>
          В каталог
        </button>
      </div>
    );
  }

  const favorite = isFavorite(anime.slug);
  const score = scoreLabel(anime.score);
  const resume = history.find((entry) => entry.slug === anime.slug);
  const lastEpisode = anime.episodesOut ?? anime.episodesTotal ?? 0;
  const startEpisode = Math.max(1, resume?.episode ?? lastEpisode ?? 1);
  const episodes = anime.episodes ?? [];
  const similar = similarTo(anime);
  const watchHref = `/watch/${anime.slug}/${startEpisode}`;

  const share = async () => {
    const url = animeUrl(anime.slug);
    const data = { title: anime.title, text: `${anime.title} — смотреть на Ani-Heart`, url };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch {
        /* пользователь отменил */
      }
    }
    await openExternal(url);
  };

  return (
    <div>
      <div className={`detailMini${stuck ? ' detailMini--on' : ''}`}>
        <div className="detailMini__inner">
          <button className="icon-btn" aria-label="Назад" onClick={() => navigate(-1)}>
            <ChevronLeftIcon width={19} height={19} />
          </button>
          <span className="detailMini__title">{anime.title}</span>
          <Link className="btn btn--primary btn--sm" to={watchHref} onClick={() => haptic(8)}>
            <PlayIcon width={13} height={13} /> Смотреть
          </Link>
        </div>
      </div>

      <div className="detail__hero">
        <div className="detail__backdrop">
          <SmartImage src={anime.poster} alt="" title={anime.title} eager />
        </div>

        <div className="detail__floatbar">
          <button className="icon-btn" aria-label="Назад" onClick={() => navigate(-1)}>
            <ChevronLeftIcon width={19} height={19} />
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="icon-btn" aria-label="Поделиться" onClick={() => void share()}>
              <ShareIcon width={18} height={18} />
            </button>
            <button
              className={`icon-btn${favorite ? ' icon-btn--accent' : ''}`}
              aria-label={favorite ? 'Убрать из закладок' : 'В закладки'}
              onClick={() => {
                haptic(12);
                toggle(anime.slug);
              }}
            >
              {favorite ? (
                <HeartFilledIcon width={18} height={18} />
              ) : (
                <HeartIcon width={18} height={18} />
              )}
            </button>
          </div>
        </div>

        <div className="detail__headline">
          <div className="detail__poster">
            <SmartImage src={anime.poster} alt={`Постер ${anime.title}`} title={anime.title} eager />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 className="detail__title">{anime.title}</h1>
            <div className="detail__metaRow">
              {score && (
                <span className="scoreBadge">
                  <StarIcon width={11} height={11} /> {score}
                </span>
              )}
              <span>{anime.kind}</span>
              <span>·</span>
              <span>{anime.year}</span>
              {anime.status && (
                <>
                  <span>·</span>
                  <span>{statusLabel[anime.status]}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="detail__actions">
        <Link className="btn btn--primary" to={watchHref} onClick={() => haptic(8)}>
          <PlayIcon width={15} height={15} />
          {resume ? `Продолжить · ${episodeLabelShort(resume.episode)}` : 'Смотреть'}
          {!resume && startEpisode > 1 ? ` · ${episodeLabelShort(startEpisode)}` : ''}
        </Link>
        <button
          className="btn"
          onClick={() => openSite(watchUrl(anime.slug, startEpisode))}
          aria-label="Открыть на Ani-Heart"
          title="Открыть на Ani-Heart"
        >
          <ExternalIcon width={16} height={16} />
        </button>
      </div>

      <div ref={sentinelRef} className="detailSentinel" />

      {anime.genres && anime.genres.length > 0 && (
        <div className="chips no-scrollbar" style={{ padding: '14px 16px 0' }}>
          {anime.genres.map((genre) => (
            <Link
              key={genre}
              className="chip chip--tag"
              to={`/catalog?genre=${encodeURIComponent(genre)}`}
            >
              {genre}
            </Link>
          ))}
        </div>
      )}

      {anime.synopsis && (
        <>
          <p className="about">{expanded ? anime.synopsis : teaser(anime.synopsis)}</p>
          {anime.synopsis.length > TEASER_LENGTH && (
            <button className="linkBtn" onClick={() => setExpanded((value) => !value)}>
              {expanded ? 'Свернуть' : 'Читать далее'}
            </button>
          )}
        </>
      )}

      <dl className="metaList">
        <div className="metaRow">
          <dt>Эпизоды</dt>
          <dd>{progressLabel(anime) ?? episodeTitle(anime)}</dd>
        </div>
        <div className="metaRow">
          <dt>Статус</dt>
          <dd>{anime.status ? statusLabel[anime.status] : '—'}</dd>
        </div>
        {anime.original && (
          <div className="metaRow">
            <dt>Оригинал</dt>
            <dd>{anime.original}</dd>
          </div>
        )}
        {anime.voices && (
          <div className="metaRow">
            <dt>Озвучка</dt>
            <dd>{anime.voices.join(', ')}</dd>
          </div>
        )}
        {anime.country && (
          <div className="metaRow">
            <dt>Страна</dt>
            <dd>{anime.country}</dd>
          </div>
        )}
      </dl>

      {episodes.length > 0 && (
        <Section
          title="Эпизоды"
          badge={`${episodes.length}`}
          to={watchHref}
          linkText="Смотреть"
        >
          <div className="episodes">
            {episodes.slice(0, 12).map((episode) => (
              <Link
                key={episode.number}
                className={`episode${resume?.episode === episode.number ? ' episode--current' : ''}`}
                to={`/watch/${anime.slug}/${episode.number}`}
                onClick={() => haptic(6)}
              >
                <div className="episode__thumb">
                  {episode.thumb ? (
                    <img
                      src={episode.thumb}
                      alt={`Кадр ${episode.number} серии`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <span>{episode.number}</span>
                  <span className="episode__play">
                    <PlayIcon width={22} height={22} />
                  </span>
                </div>
                <div className="episode__body">
                  <b>Серия {episode.number}</b>
                  <span>{episode.duration ?? episode.quality ?? ''}</span>
                </div>
              </Link>
            ))}
          </div>
          {episodes.length > 12 && (
            <div className="pad" style={{ marginTop: 12 }}>
              <Link className="btn btn--block btn--ghost" to={`/watch/${anime.slug}/1`}>
                Все {episodes.length} серий
              </Link>
            </div>
          )}
        </Section>
      )}

      {similar.length > 0 && (
        <Section
          title="Похожие аниме"
          to={`/catalog?genre=${encodeURIComponent(similar[0].genres?.[0] ?? '')}`}
        >
          <Row>
            {similar.map((item) => (
              <PosterCard key={item.slug} anime={item} />
            ))}
          </Row>
        </Section>
      )}

      <div className="pad" style={{ marginTop: 22 }}>
        <button className="btn btn--block" onClick={() => openSite(animeUrl(anime.slug))}>
          <ExternalIcon width={16} height={16} />
          Открыть страницу на Ani-Heart
        </button>
      </div>

      <p className="footerNote">
        Если встроенный плеер не загрузился — откройте тайтл на самом Ani-Heart:{' '}
        {isNativeApp()
          ? 'страница сайта откроется внутри приложения, без перехода в браузер.'
          : 'в приложении для Android она откроется внутри приложения, в браузере — в новой вкладке.'}
      </p>
    </div>
  );
}
