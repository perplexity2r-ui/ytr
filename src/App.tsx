import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import { isNativeApp } from './lib/native';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Catalog } from './pages/Catalog';
import { Search } from './pages/Search';
import { AnimePage } from './pages/AnimePage';
import { Player } from './pages/Player';
import { SchedulePage } from './pages/SchedulePage';
import { Favorites } from './pages/Favorites';
import { Profile } from './pages/Profile';

// В нативной сборке Capacitor отдаёт статику с https://localhost,
// поэтому используем hash-роутинг — прямые ссылки на экраны не ломаются.
const Router = isNativeApp() ? HashRouter : BrowserRouter;

export function App() {
  return (
    <Router>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="catalog" element={<Catalog />} />
          <Route path="search" element={<Search />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="profile" element={<Profile />} />
          <Route path="anime/:slug" element={<AnimePage />} />
        </Route>
        <Route path="watch/:slug/:episode" element={<Player />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Router>
  );
}
