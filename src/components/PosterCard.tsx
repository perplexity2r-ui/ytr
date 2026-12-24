import { Link } from 'react-router-dom';
import type { Anime } from '../data/catalog';
import { scoreLabel } from '../lib/format';
import { haptic } from '../lib/storage';
import { SmartImage } from './SmartImage';
import { PlayIcon, StarIcon } from './Icons';

interface Props {
  anime: Anime;
  /** Подпись в левом нижнем углу постера (например «39 серия») */
  caption?: string;
  eager?: boolean;
}

/**
 * Постер тайтла: тап по обложке/названию — карточка тайтла,
 * отдельная кнопка ▶ — сразу к просмотру (без лишнего перехода).
 */
export function PosterCard({ anime, caption, eager }: Props) {
  const score = scoreLabel(anime.score);
  const total = anime.episodesTotal;
  const out = anime.episodesOut ?? total;
  const progress = total && out ? Math.min(100, Math.round((out / total) * 100)) : null;
  const lastEpisode = Math.max(1, anime.episodesOut ?? anime.episodesTotal ?? 1);

  return (
    <div className="poster">
      <div className="poster__media">
        <Link
          className="poster__link"
          to={`/anime/${anime.slug}`}
          aria-label={anime.title}
          onClick={() => haptic(6)}
        >
          <SmartImage
            src={anime.poster}
            alt={`Постер аниме ${anime.title}`}
            title={anime.title}
            showInitials
            eager={eager}
          />
        </Link>

        {score && (
          <span className="poster__score">
            <StarIcon />
            {score}
          </span>
        )}

        {anime.status === 'ongoing' && (
          <span className="poster__badge poster__badge--live">онгоинг</span>
        )}
        {anime.status === 'announced' && <span className="poster__badge">анонс</span>}

        {caption && <span className="poster__ep">{caption}</span>}

        {progress !== null && !caption && (
          <div className="poster__progress">
            <span style={{ width: `${progress}%` }} />
          </div>
        )}

        <Link
          className="poster__play"
          to={`/watch/${anime.slug}/${lastEpisode}`}
          aria-label={`Смотреть ${anime.title}`}
          onClick={() => haptic(8)}
        >
          <PlayIcon width={15} height={15} />
        </Link>
      </div>

      <Link className="poster__title" to={`/anime/${anime.slug}`} onClick={() => haptic(6)}>
        {anime.title}
      </Link>
      <div className="poster__meta">
        {anime.kind} · {anime.year}
      </div>
    </div>
  );
}
