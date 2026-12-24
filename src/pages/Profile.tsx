import { Link } from 'react-router-dom';
import { catalog, getAnime } from '../data/catalog';
import { formatDate } from '../lib/format';
import { haptic, useFavorites, useHistory, useSettings } from '../lib/storage';
import { openExternal, isNativeApp } from '../lib/native';
import { useInstall } from '../lib/install';
import { SmartThumb } from '../components/SmartImage';
import {
  BookmarkIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  ExternalIcon,
  EyeIcon,
  GridIcon,
  HeartIcon,
  InfoIcon,
  TrashIcon,
} from '../components/Icons';

export function Profile() {
  const { favorites } = useFavorites();
  const { history, remove, clear } = useHistory();
  const { settings, update } = useSettings();
  const { canInstall, install, installed, iosHint } = useInstall();

  return (
    <div>
      <div className="profileHead">
        <div className="avatar">AH</div>
        <div>
          <h1>Гость</h1>
          <p className="small muted" style={{ marginTop: 2 }}>
            {isNativeApp() ? 'Мобильное приложение · Android' : 'Веб-версия приложения'}
          </p>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <b>{favorites.length}</b>
          <span>в закладках</span>
        </div>
        <div className="stat">
          <b>{history.length}</b>
          <span>в истории</span>
        </div>
        <div className="stat">
          <b>{catalog.length}</b>
          <span>тайтлов</span>
        </div>
      </div>

      {(canInstall || iosHint) && !installed && (
        <div className="installBanner" style={{ marginTop: 4 }}>
          <span className="installBanner__icon">
            <DownloadIcon width={19} height={19} />
          </span>
          <div className="installBanner__text">
            <b>Поставить на телефон</b>
            <span>
              {canInstall
                ? 'Работает офлайн, открывается с иконки на рабочем столе'
                : 'Safari: «Поделиться» → «На экран „Домой“»'}
            </span>
          </div>
          {canInstall && (
            <button className="btn btn--sm btn--primary" onClick={() => void install()}>
              Установить
            </button>
          )}
        </div>
      )}

      {installed && (
        <div className="card" style={{ margin: '4px 16px 0', display: 'flex', gap: 10, alignItems: 'center' }}>
          <CheckIcon width={17} height={17} style={{ color: '#37d99b' }} />
          <span className="small">Приложение установлено — спасибо!</span>
        </div>
      )}

      <div className="section__head" style={{ marginTop: 24 }}>
        <h2 className="section__title">История просмотра</h2>
        {history.length > 0 && (
          <button
            className="section__link"
            onClick={() => {
              clear();
              haptic(12);
            }}
          >
            <TrashIcon width={13} height={13} /> Очистить
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <p className="small muted pad">
          Здесь появятся серии, которые вы открывали. Продолжить просмотр можно с главной.
        </p>
      ) : (
        <div className="stack gap-10" style={{ padding: '0 16px' }}>
          {history.slice(0, 6).map((entry) => {
            const anime = getAnime(entry.slug);
            if (!anime) return null;
            return (
              <div key={entry.slug} className="scheduleRow">
                <SmartThumb
                  src={anime.poster}
                  alt={anime.title}
                  title={anime.title}
                  width={44}
                  height={62}
                />
                <div className="scheduleRow__body">
                  <Link className="scheduleRow__title" to={`/watch/${entry.slug}/${entry.episode}`}>
                    {anime.title}
                  </Link>
                  <div className="scheduleRow__meta">
                    <span>Серия {entry.episode}</span>
                    <span>·</span>
                    <span>{formatDate(entry.at)}</span>
                  </div>
                </div>
                <button
                  className="icon-btn"
                  style={{ width: 32, height: 32, borderRadius: 10 }}
                  aria-label="Удалить из истории"
                  onClick={() => remove(entry.slug)}
                >
                  <TrashIcon width={14} height={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="section__head" style={{ marginTop: 24 }}>
        <h2 className="section__title">Настройки</h2>
      </div>

      <div className="listCard">
        <button
          className="listRow"
          onClick={() => {
            update({ haptics: !settings.haptics });
            haptic(8);
          }}
        >
          <span className="listRow__icon">
            <HeartIcon width={16} height={16} />
          </span>
          Вибрация при нажатиях
          <span className={`switch${settings.haptics ? ' switch--on' : ''}`} />
        </button>
        <button
          className="listRow"
          onClick={() => {
            const next = !settings.reduceMotion;
            update({ reduceMotion: next });
            document.documentElement.classList.toggle('reduce-motion', next);
          }}
        >
          <span className="listRow__icon">
            <EyeIcon width={16} height={16} />
          </span>
          Меньше анимаций
          <span className={`switch${settings.reduceMotion ? ' switch--on' : ''}`} />
        </button>
        <button className="listRow" onClick={() => void openExternal('https://ani-heart.com')}>
          <span className="listRow__icon">
            <ExternalIcon width={16} height={16} />
          </span>
          Открыть полную версию сайта
          <span className="listRow__chevron">›</span>
        </button>
      </div>

      <div className="section__head" style={{ marginTop: 24 }}>
        <h2 className="section__title">Приложение</h2>
      </div>

      <div className="listCard">
        <Link className="listRow" to="/catalog">
          <span className="listRow__icon">
            <GridIcon width={16} height={16} />
          </span>
          Каталог аниме
          <span className="listRow__chevron">›</span>
        </Link>
        <Link className="listRow" to="/favorites">
          <span className="listRow__icon">
            <BookmarkIcon width={16} height={16} />
          </span>
          Мои закладки
          <span className="listRow__chevron">›</span>
        </Link>
        <Link className="listRow" to="/schedule">
          <span className="listRow__icon">
            <ClockIcon width={16} height={16} />
          </span>
          Расписание серий
          <span className="listRow__chevron">›</span>
        </Link>
        <div className="listRow">
          <span className="listRow__icon">
            <InfoIcon width={16} height={16} />
          </span>
          Версия
          <span className="muted small" style={{ marginLeft: 'auto' }}>
            1.0.0
          </span>
        </div>
      </div>

      <p className="footerNote">
        Ani-Heart Mobile — клиент каталога ani-heart.com.
        <br />
        Постеры и кадры загружаются с CDN сайта, видео воспроизводится плеером Ani-Heart.
      </p>
    </div>
  );
}
