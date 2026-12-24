import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAnime } from '../data/catalog';
import { watchUrl } from '../lib/format';
import { haptic, useFavorites, useHistory } from '../lib/storage';
import { isNativeApp, openSite } from '../lib/native';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalIcon,
  HeartFilledIcon,
  HeartIcon,
  InfoIcon,
  PlayIcon,
} from '../components/Icons';

export function Player() {
  const { slug = '', episode = '1' } = useParams();
  const navigate = useNavigate();
  const anime = getAnime(slug);
  const ep = Math.max(1, Number.parseInt(episode, 10) || 1);
  const { track } = useHistory();
  const { isFavorite, toggle } = useFavorites();
  const stripRef = useRef<HTMLDivElement>(null);

  const total = anime?.episodes?.length ?? anime?.episodesOut ?? anime?.episodesTotal ?? 0;
  const list =
    anime?.episodes?.map((item) => item.number) ??
    Array.from({ length: total }, (_, index) => index + 1);
  // У фильмов на сайте одна страница просмотра, без выбора серии
  const single = anime?.kind === 'Фильм' || (anime?.episodesTotal ?? 0) <= 1;
  const src = single ? watchUrl(slug) : watchUrl(slug, ep);

  useEffect(() => {
    if (!anime) return;
    track(anime.slug, ep);
    document.title = `${anime.title} · серия ${ep} — Ani-Heart`;
    return () => {
      document.title = 'Ani-Heart — аниме в озвучке';
    };
    // трекаем только смену серии/тайтла
  }, [anime, ep, track]);

  useEffect(() => {
    const active = stripRef.current?.querySelector('.epChip--active');
    active?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [ep]);

  if (!anime) {
    return (
      <div className="player">
        <div className="player__bar">
          <button className="icon-btn" aria-label="Назад" onClick={() => navigate(-1)}>
            <ChevronLeftIcon width={19} height={19} />
          </button>
          <div className="player__title">
            <b>Тайтл не найден</b>
            <span>Откройте каталог</span>
          </div>
        </div>
        <div className="empty" style={{ paddingTop: 40 }}>
          <p>Этого тайтла нет в офлайн-каталоге приложения.</p>
          <Link className="btn btn--primary" to="/catalog">
            В каталог
          </Link>
        </div>
      </div>
    );
  }

  const favorite = isFavorite(anime.slug);

  return (
    <div className="player">
      <div className="player__bar">
        <button className="icon-btn" aria-label="Назад" onClick={() => navigate(-1)}>
          <ChevronLeftIcon width={19} height={19} />
        </button>
        <Link className="player__title" to={`/anime/${anime.slug}`}>
          <b>{anime.title}</b>
          <span>
            {single ? 'Фильм' : `Серия ${ep}${total ? ` из ${total}` : ''}`} ·{' '}
            {anime.voices?.[0] ?? 'озвучка Ani-Heart'}
          </span>
        </Link>
        <button
          className={`icon-btn${favorite ? ' icon-btn--accent' : ''}`}
          aria-label="В закладки"
          onClick={() => {
            haptic(12);
            toggle(anime.slug);
          }}
        >
          {favorite ? <HeartFilledIcon width={17} height={17} /> : <HeartIcon width={17} height={17} />}
        </button>
      </div>

      <div className="player__stage">
        <iframe
          key={src}
          src={src}
          title={`${anime.title} — серия ${ep}`}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
        />
      </div>

      {!single && (
        <div className="player__nav">
          <button
            className="btn"
            disabled={ep <= 1}
            style={{ opacity: ep <= 1 ? 0.45 : 1 }}
            onClick={() => navigate(`/watch/${anime.slug}/${ep - 1}`)}
          >
            <ChevronLeftIcon width={16} height={16} /> Предыдущая
          </button>
          <button
            className="btn btn--primary"
            disabled={!total || ep >= total}
            style={{ opacity: !total || ep >= total ? 0.5 : 1 }}
            onClick={() => navigate(`/watch/${anime.slug}/${ep + 1}`)}
          >
            Следующая <ChevronRightIcon width={16} height={16} />
          </button>
        </div>
      )}

      <div className="player__hint">
        <InfoIcon />
        <span>
          {isNativeApp() ? (
            <>
              Плеер Ani-Heart (Kodik). Рекламные запросы блокируются на уровне приложения,
              но собственные прероллы и оверлеи плеера могут остаться — их убирает только
              сам сервис.
            </>
          ) : (
            <>
              Рекламу показывает сам плеер Kodik внутри встроенного фрейма — из веб-версии
              её не убрать. В Android-приложении блокировка уже включена; в браузере
              рекламу убирает блокировщик вроде uBlock Origin.
            </>
          )}{' '}
          {isNativeApp()
            ? 'Если экран остаётся чёрным — нажмите «Открыть серию на Ani-Heart»: сайт откроется внутри приложения.'
            : 'Если экран остаётся чёрным — откройте серию в браузере, история сохранится.'}
        </span>
      </div>

      {!single && (
        <div className="epStrip no-scrollbar" ref={stripRef}>
        {list.slice(0, 200).map((number) => (
          <Link
            key={number}
            to={`/watch/${anime.slug}/${number}`}
            className={`epChip${number === ep ? ' epChip--active' : ''}`}
            onClick={() => haptic(6)}
          >
            {number}
            </Link>
          ))}
        </div>
      )}

      <div className="pad" style={{ paddingBottom: 18 }}>
        <button className="btn btn--block" onClick={() => openSite(src)}>
          <ExternalIcon width={16} height={16} />
          Открыть серию на Ani-Heart
        </button>
      </div>

      <div className="pad" style={{ paddingBottom: 22 }}>
        <Link className="btn btn--block btn--ghost" to={`/anime/${anime.slug}`}>
          <PlayIcon width={16} height={16} />
          О тайтле, озвучке и эпизодах
        </Link>
      </div>
    </div>
  );
}
