import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAnime, similarTo, statusLabel } from '../data/catalog';
import { animeUrl, episodeLabelShort, episodeTitle, progressLabel, scoreLabel, watchUrl } from '../lib/format';
import { haptic, useFavorites } from '../lib/storage';
import { openExternal } from '../lib/native';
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

export function AnimePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const anime = slug ? getAnime(slug) : undefined;
  const [expanded, setExpanded] = useState(false);
  const { isFavorite, toggle } = useFavorites();

  useEffect(() => {
    if (anime) document.title = `${anime.title} — Ani-Heart`;
    return () => {
      document.title = 'Ani-Heart — аниме в озвучке';
    };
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
  const startEpisode = anime.episodesOut ?? anime.episodesTotal ?? 0;
  const episodes = anime.episodes ?? [];
  const similar = similarTo(anime);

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
        <Link
          className="btn btn--primary"
          to={`/watch/${anime.slug}/${Math.max(1, startEpisode || 1)}`}
        >
          <PlayIcon width={15} height={15} />
          Смотреть
          {startEpisode > 1 ? ` · ${episodeLabelShort(startEpisode)}` : ''}
        </Link>
        <button
          className="btn"
          onClick={() => void openExternal(watchUrl(anime.slug, startEpisode || undefined))}
          aria-label="Открыть на сайте"
        >
          <ExternalIcon width={16} height={16} />
        </button>
      </div>

      {anime.genres && anime.genres.length > 0 && (
        <div className="chips no-scrollbar" style={{ padding: '14px 16px 0' }}>
          {anime.genres.map((genre) => (
            <Link key={genre} className="chip chip--tag" to={`/catalog?genre=${encodeURIComponent(genre)}`}>
              {genre}
            </Link>
          ))}
        </div>
      )}

      {anime.synopsis && (
        <>
          <p className={`about${expanded ? '' : ' about--clamped'}`}>{anime.synopsis}</p>
          <button className="linkBtn" onClick={() => setExpanded((value) => !value)}>
            {expanded ? 'Свернуть' : 'Читать далее'}
          </button>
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
        <div className="metaRow">
          <dt>Плеер</dt>
          <dd>Ani-Heart · Kodik · до 1080p</dd>
        </div>
      </dl>

      {episodes.length > 0 && (
        <Section title="Эпизоды" badge={`${episodes.length}`} to={`/watch/${anime.slug}/${Math.max(1, startEpisode || 1)}`} linkText="Смотреть">
          <div className="episodes">
            {episodes.slice(0, 12).map((episode) => (
              <Link
                key={episode.number}
                className="episode"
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
        <Section title="Похожие аниме" to={`/catalog?genre=${encodeURIComponent(similar[0].genres?.[0] ?? '')}`}>
          <Row>
            {similar.map((item) => (
              <PosterCard key={item.slug} anime={item} />
            ))}
          </Row>
        </Section>
      )}

      <div className="pad" style={{ marginTop: 22 }}>
        <button
          className="btn btn--block"
          onClick={() => void openExternal(animeUrl(anime.slug))}
        >
          <ExternalIcon width={16} height={16} />
          Открыть страницу на ani-heart.com
        </button>
      </div>

      <p className="footerNote">
        Если встроенный плеер не загрузился — откройте тайтл на сайте: он откроется во встроенном
        браузере приложения.
      </p>
    </div>
  );
}
