import { Link } from 'react-router-dom';
import { getAnime } from '../data/catalog';
import { dayKey, dayLabel, scheduleDays } from '../data/schedule';
import { episodesWord } from '../lib/format';
import { SmartThumb } from '../components/SmartImage';
import { ClockIcon, SparkIcon } from '../components/Icons';

export function SchedulePage() {
  const days = scheduleDays();
  const today = dayKey(new Date());

  return (
    <div>
      <div className="pad" style={{ paddingTop: 6, paddingBottom: 6 }}>
        <h1 style={{ fontSize: 24, fontWeight: 850, letterSpacing: '-0.7px' }}>Расписание</h1>
        <p className="small muted" style={{ marginTop: 6, lineHeight: 1.5 }}>
          Время выхода серий по вашему часовому поясу. Новые серии появляются на Ani-Heart вскоре
          после выхода.
        </p>
      </div>

      <div className="chips no-scrollbar" style={{ padding: '14px 16px 4px' }}>
        {days.map(({ date, entries }) => (
          <a
            key={dayKey(date)}
            className={`chip${dayKey(date) === today ? ' chip--active' : ''}`}
            href={`#day-${dayKey(date)}`}
          >
            {dayKey(date) === today
              ? 'Сегодня'
              : date.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric' })}
            {entries.length > 0 && ` · ${entries.length}`}
          </a>
        ))}
      </div>

      {days.map(({ date, entries }) => (
        <section key={dayKey(date)} id={`day-${dayKey(date)}`}>
          <div className="dayHead">
            <h2>{dayLabel(date)}</h2>
            {entries.length > 0 && (
              <span>
                {entries.length} {episodesWord(entries.length)}
              </span>
            )}
          </div>

          {entries.length === 0 ? (
            <p className="small muted pad">Выходов серий не ожидается — хорошее время для закладок.</p>
          ) : (
            <div className="scheduleList">
              {entries.map((entry) => {
                const anime = getAnime(entry.slug);
                if (!anime) return null;
                return (
                  <Link
                    key={`${entry.slug}-${entry.episode}`}
                    className="scheduleRow"
                    to={`/anime/${anime.slug}`}
                  >
                    <span className="scheduleRow__time">{entry.time}</span>
                    <SmartThumb
                      src={anime.poster}
                      alt={anime.title}
                      title={anime.title}
                      width={44}
                      height={62}
                    />
                    <div className="scheduleRow__body">
                      <div className="scheduleRow__title">{anime.title}</div>
                      <div className="scheduleRow__meta">
                        <span className={`dotStatus${entry.released ? '' : ' dotStatus--wait'}`}>
                          {entry.released ? 'Выпущена' : 'Ожидается'}
                        </span>
                        <span>
                          {entry.episode} {episodesWord(entry.episode)}
                          {entry.total ? ` из ${entry.total}` : ''}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      ))}

      <div className="card" style={{ margin: '24px 16px 0', display: 'flex', gap: 12 }}>
        <ClockIcon width={20} height={20} style={{ color: '#b9a7ff', flex: '0 0 auto' }} />
        <div className="small muted" style={{ lineHeight: 1.55 }}>
          <b style={{ color: 'var(--text)' }}>Не пропустите серию.</b> Добавьте тайтл в закладки —
          он появится на вкладке «Закладки», а вышедшие серии всегда под рукой.
        </div>
      </div>

      <p className="footerNote">
        <SparkIcon width={12} height={12} style={{ display: 'inline', verticalAlign: '-1px' }} />{' '}
        Данные расписания — с ani-heart.com/schedule
      </p>
    </div>
  );
}
