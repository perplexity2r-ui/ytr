import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useFavorites, haptic } from '../lib/storage';
import {
  CalendarIcon,
  GridIcon,
  HeartIcon,
  HomeIcon,
  LogoIcon,
  SearchIcon,
  UserIcon,
} from './Icons';

const tabs = [
  { to: '/', label: 'Главная', icon: HomeIcon, end: true },
  { to: '/catalog', label: 'Каталог', icon: GridIcon, end: false },
  { to: '/schedule', label: 'Расписание', icon: CalendarIcon, end: false },
  { to: '/favorites', label: 'Закладки', icon: HeartIcon, end: false },
  { to: '/profile', label: 'Профиль', icon: UserIcon, end: false },
];

/** Экраны без общей шапки — у них своя навигация сверху. */
const NO_TOPBAR = [/^\/anime\//, /^\/watch\//, /^\/search/];
/** Экраны без нижней навигации — только полноэкранный плеер. */
const NO_TABBAR = [/^\/watch\//];

/** Индикатор отсутствия сети: каталог и закладки остаются доступны офлайн. */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { favorites } = useFavorites();
  const noTopbar = NO_TOPBAR.some((re) => re.test(pathname));
  const noTabbar = NO_TABBAR.some((re) => re.test(pathname));
  const online = useOnline();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  // Горячая клавиша «/» открывает поиск — как в вебе, удобно с клавиатуры
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return;
      event.preventDefault();
      navigate('/search');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <>
      <div className={`app${noTabbar ? ' app--bare' : ''}`}>
        {!noTopbar && (
          <header className="topbar">
            <Link className="brand" to="/" onClick={() => haptic(5)}>
              <span className="brand__mark">
                <LogoIcon />
              </span>
              <span className="brand__text">
                <span className="brand__title">Ani-Heart</span>
                <span className="brand__sub">аниме в озвучке</span>
              </span>
            </Link>

            <Link className="searchTrigger" to="/search" onClick={() => haptic(5)}>
              <SearchIcon width={17} height={17} />
              <span>Поиск по каталогу</span>
              <kbd>/</kbd>
            </Link>

            <Link
              className="icon-btn topbar__searchIcon"
              to="/search"
              aria-label="Поиск"
              onClick={() => haptic(5)}
            >
              <SearchIcon width={19} height={19} />
            </Link>
          </header>
        )}

        {!online && (
          <div className="offlinePill">Нет сети — каталог и закладки работают офлайн</div>
        )}

        <main key={pathname} className="page">
          <Outlet />
        </main>
      </div>

      {!noTabbar && (
        <nav className="tabbar" aria-label="Навигация">
          <div className="tabbar__brand">
            <span className="brand__mark">
              <LogoIcon />
            </span>
            <span className="brand__text">
              <span className="brand__title">Ani-Heart</span>
              <span className="brand__sub">аниме в озвучке</span>
            </span>
          </div>

          <Link className="tabbar__search" to="/search" onClick={() => haptic(5)}>
            <SearchIcon width={20} height={20} />
            <span>Поиск</span>
          </Link>

          {tabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `tab${isActive ? ' tab--active' : ''}`}
              onClick={() => haptic(5)}
            >
              <Icon />
              <span className="tab__dot">{label}</span>
              {to === '/favorites' && favorites.length > 0 && (
                <span className="tab__badge">{favorites.length > 9 ? '9+' : favorites.length}</span>
              )}
            </NavLink>
          ))}
        </nav>
      )}
    </>
  );
}
