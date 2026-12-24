import { Link } from 'react-router-dom';
import { getAnime } from '../data/catalog';
import { titlesWord } from '../lib/format';
import { useFavorites } from '../lib/storage';
import { PosterCard } from '../components/PosterCard';
import { HeartIcon } from '../components/Icons';

export function Favorites() {
  const { favorites } = useFavorites();
  const items = favorites.map(getAnime).filter((item) => Boolean(item));

  return (
    <div className="pad" style={{ paddingTop: 6 }}>
      <div className="rowBetween" style={{ paddingBottom: 14 }}>
        <h1 style={{ fontSize: 24, fontWeight: 850, letterSpacing: '-0.7px' }}>Закладки</h1>
        {items.length > 0 && (
          <span className="small muted">
            {items.length} {titlesWord(items.length)}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="empty" style={{ paddingTop: 60 }}>
          <div className="empty__icon">
            <HeartIcon />
          </div>
          <h3>Пока пусто</h3>
          <p>
            Нажмите сердечко на странице тайтла — он появится здесь. Закладки хранятся на
            устройстве и работают офлайн.
          </p>
          <Link className="btn btn--primary" to="/catalog">
            Открыть каталог
          </Link>
        </div>
      ) : (
        <div className="grid" style={{ padding: 0 }}>
          {items.map((anime) => (
            <PosterCard key={anime!.slug} anime={anime!} />
          ))}
        </div>
      )}
    </div>
  );
}
