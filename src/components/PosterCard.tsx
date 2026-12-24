import { Link } from 'react-router-dom';
import type { Anime } from '../data/catalog';
import { scoreLabel } from '../lib/format';
import { haptic } from '../lib/storage';
import { SmartImage } from './SmartImage';
import { StarIcon } from './Icons';

interface Props {
  anime: Anime;
  /** Подпись в левом нижнем углу постера (например «39 серия») */
  caption?: string;
  eager?: boolean;
}

export function PosterCard({ anime, caption, eager }: Props) {
  const score = scoreLabel(anime.score);
  const total = anime.episodesTotal;
  const out = anime.episodesOut ?? total;
  const progress = total && out ? Math.min(100, Math.round((out / total) * 100)) : null;

  return (
    <Link className="poster" to={`/anime/${anime.slug}`} onClick={() => haptic(6)}>
      <div className="poster__media">
        <SmartImage
          src={anime.poster}
          alt={`Постер аниме ${anime.title}`}
          title={anime.title}
          showInitials
          eager={eager}
        />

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
      </div>
      <div className="poster__title">{anime.title}</div>
      <div className="poster__meta">
        {anime.kind} · {anime.year}
      </div>
    </Link>
  );
}
