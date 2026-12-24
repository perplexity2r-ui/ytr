import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon } from './Icons';

interface SectionProps {
  title: string;
  badge?: string;
  to?: string;
  linkText?: string;
  children: ReactNode;
}

export function Section({ title, badge, to, linkText = 'Все', children }: SectionProps) {
  return (
    <section className="section">
      <div className="section__head">
        <h2 className="section__title">
          {title}
          {badge && <em>{badge}</em>}
        </h2>
        {to && (
          <Link className="section__link" to={to}>
            {linkText}
            <ChevronRightIcon width={14} height={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="row no-scrollbar">{children}</div>;
}
