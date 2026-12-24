import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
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

/** Маршруты, где нужен собственный заголовок вместо общей шапки. */
const BARE_ROUTES = [/^\/anime\//, /^\/watch\//, /^\/search/];

export function Layout() {
  const { pathname } = useLocation();
  const { favorites } = useFavorites();
  const bare = BARE_ROUTES.some((re) => re.test(pathname));
  const online = useOnline();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <>
      <div className={`app${bare ? ' app--bare' : ''}`}>
        {!bare && (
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
            <Link className="icon-btn" to="/search" aria-label="Поиск" onClick={() => haptic(5)}>
              <SearchIcon width={19} height={19} />
            </Link>
            <Link
              className="icon-btn"
              to="/profile"
              aria-label="Профиль"
              onClick={() => haptic(5)}
            >
              <UserIcon width={19} height={19} />
            </Link>
          </header>
        )}

        {!online && (
          <div className="offlinePill">
            Нет сети — каталог и закладки работают офлайн
          </div>
        )}

        <main key={pathname} className="page">
          <Outlet />
        </main>
      </div>

      {!bare && (
        <nav className="tabbar" aria-label="Навигация">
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
