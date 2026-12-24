import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  featured,
  fresh,
  getAnime,
  topAllTime,
  trending,
  updates,
} from '../data/catalog';
import { dayLabel, todayEntries } from '../data/schedule';
import { episodeLabelShort, episodeTitle, scoreLabel } from '../lib/format';
import { useHistory } from '../lib/storage';
import { useInstall } from '../lib/install';
import { PosterCard } from '../components/PosterCard';
import { Row, Section } from '../components/Section';
import { SmartImage, SmartThumb } from '../components/SmartImage';
import {
  ChevronRightIcon,
  DownloadIcon,
  HeartFilledIcon,
  PlayIcon,
  SparkIcon,
  StarIcon,
} from '../components/Icons';
import { haptic, useFavorites } from '../lib/storage';

function InstallBanner() {
  const { canInstall, install, iosHint } = useInstall();
  if (!canInstall && !iosHint) return null;

  return (
    <div className="installBanner">
      <span className="installBanner__icon">
        <DownloadIcon width={19} height={19} />
      </span>
      <div className="installBanner__text">
        <b>Установить приложение</b>
        <span>
          {canInstall
            ? 'Иконка на рабочем столе, полноэкранный режим и работа офлайн'
            : 'Safari: «Поделиться» → «На экран „Домой“»'}
        </span>
      </div>
      {canInstall && (
        <button className="btn btn--sm btn--primary" onClick={() => void install()}>
          Добавить
        </button>
      )}
    </div>
  );
}

function Hero() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const { isFavorite, toggle } = useFavorites();

  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const card = node.querySelector<HTMLElement>('.heroCard');
        if (!card) return;
        const step = card.offsetWidth + 12;
        setIndex(Math.round(node.scrollLeft / step));
      });
    };
    node.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      node.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="hero">
      <div className="hero__track no-scrollbar" ref={trackRef}>
        {featured.map((anime, i) => {
          const score = scoreLabel(anime.score);
          const favorite = isFavorite(anime.slug);
          const episode = anime.episodesOut ?? anime.episodesTotal ?? 1;
          return (
            <article className="heroCard" key={anime.slug}>
              <SmartImage src={anime.poster} alt="" title={anime.title} eager={i === 0} />
              <div className="heroCard__shade" />
              <div className="heroCard__top">
                <span className="pill pill--accent">
                  <SparkIcon width={12} height={12} /> {i === 0 ? 'Топ сезона' : 'Рекомендуем'}
                </span>
                <button
                  className="icon-btn"
                  style={{ width: 34, height: 34, borderRadius: 11 }}
                  aria-label="В закладки"
                  onClick={() => {
                    haptic(10);
                    toggle(anime.slug);
                  }}
                >
                  <HeartFilledIcon
                    width={16}
                    height={16}
                    style={{ color: favorite ? '#ff2e7e' : 'rgba(255,255,255,.75)' }}
                  />
                </button>
              </div>
              <div className="heroCard__body">
                <Link to={`/anime/${anime.slug}`}>
                  <h2 className="heroCard__title">{anime.title}</h2>
                </Link>
                <div className="heroCard__meta">
                  {score && (
                    <span className="scoreBadge">
                      <StarIcon width={11} height={11} /> {score}
                    </span>
                  )}
                  <span>{anime.kind}</span>
                  <span>·</span>
                  <span>{anime.year}</span>
                  {anime.genres?.[0] && (
                    <>
                      <span>·</span>
                      <span>{anime.genres.slice(0, 2).join(', ')}</span>
                    </>
                  )}
                </div>
                <div className="heroCard__actions">
                  <Link className="btn btn--primary" to={`/watch/${anime.slug}/${episode}`}>
                    <PlayIcon width={15} height={15} /> Смотреть
                  </Link>
                  <Link className="btn btn--ghost" to={`/anime/${anime.slug}`}>
                    {episodeTitle(anime)}
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div className="hero__dots">
        {featured.map((anime, i) => (
          <span
            key={anime.slug}
            className={`hero__dot${i === index ? ' hero__dot--active' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

function ContinueWatching() {
  const { history } = useHistory();
  if (!history.length) return null;

  return (
    <Section title="Продолжить просмотр" to="/profile" linkText="История">
      <Row>
        {history.slice(0, 12).map((entry) => {
          const anime = getAnime(entry.slug);
          if (!anime) return null;
          return (
            <Link
              key={entry.slug}
              className="poster"
              to={`/watch/${entry.slug}/${entry.episode}`}
              onClick={() => haptic(6)}
            >
              <div className="poster__media">
                <SmartImage src={anime.poster} alt={anime.title} title={anime.title} showInitials />
                <span className="poster__ep">{episodeLabelShort(entry.episode)}</span>
              </div>
              <div className="poster__title">{anime.title}</div>
              <div className="poster__meta">{episodeLabelShort(entry.episode)}</div>
            </Link>
          );
        })}
      </Row>
    </Section>
  );
}

function Today() {
  const entries = todayEntries();
  if (!entries.length) return null;

  return (
    <Section title="Сегодня выходят" to="/schedule" linkText="Вся неделя">
      <div className="todayStrip no-scrollbar">
        {entries.map((entry) => {
          const anime = getAnime(entry.slug);
          if (!anime) return null;
          return (
            <Link key={`${entry.slug}-${entry.episode}`} className="todayItem" to={`/anime/${anime.slug}`}>
              <SmartThumb src={anime.poster} alt={anime.title} title={anime.title} />
              <div className="todayItem__body">
                <span className="todayItem__time">{entry.time}</span>
                <span className="todayItem__title">{anime.title}</span>
                <span className="todayItem__ep">
                  {entry.episode} {entry.total ? `из ${entry.total}` : ''} ·{' '}
                  {entry.released ? 'вышла' : 'ожидается'}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </Section>
  );
}

export function Home() {
  const { history } = useHistory();
  const today = new Date();

  return (
    <>
      <Hero />
      <InstallBanner />

      <div className="pad" style={{ marginTop: 18 }}>
        <div className="rowBetween">
          <span className="small muted">{dayLabel(today)} · сезон зима 2026</span>
          <Link className="section__link" to="/catalog">
            Каталог <ChevronRightIcon width={14} height={14} />
          </Link>
        </div>
      </div>

      {history.length === 0 && (
        <div className="pad" style={{ marginTop: 14 }}>
          <Link
            className="card rowBetween"
            to="/anime/friren-tv-2"
            style={{ display: 'flex', alignItems: 'center', gap: 12 }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>С чего начать?</div>
              <div className="tiny muted">Фрирен 2 сезон — 8.84 за сезон, 10 серий</div>
            </div>
            <PlayIcon width={18} height={18} style={{ color: '#ff2e7e' }} />
          </Link>
        </div>
      )}

      <ContinueWatching />
      <Today />

      <Section title="В тренде" badge="сейчас" to="/catalog?sort=score" linkText="Ещё">
        <Row>
          {trending.map((anime) => (
            <PosterCard key={anime.slug} anime={anime} />
          ))}
        </Row>
      </Section>

      <Section title="Топ всех времен" to="/catalog?sort=score">
        <Row>
          {topAllTime.map((anime) => (
            <PosterCard key={anime.slug} anime={anime} />
          ))}
        </Row>
      </Section>

      <Section title="Новинки" to="/catalog?sort=new">
        <Row>
          {fresh.map((anime) => (
            <PosterCard key={anime.slug} anime={anime} />
          ))}
        </Row>
      </Section>

      <Section title="Последние обновления" to="/schedule">
        <Row>
          {updates.map((anime) => (
            <PosterCard
              key={anime.slug}
              anime={anime}
              caption={
                anime.episodesOut
                  ? `${anime.episodesOut} ${anime.episodesTotal ? `из ${anime.episodesTotal}` : ''}`
                  : undefined
              }
            />
          ))}
        </Row>
      </Section>

      <p className="footerNote">
        Ani-Heart · каталог и расписание синхронизированы с{' '}
        <a href="https://ani-heart.com" target="_blank" rel="noreferrer">
          ani-heart.com
        </a>
        <br />
        Видео воспроизводится плеером сайта. Права на тайтлы принадлежат правообладателям.
      </p>
    </>
  );
}
