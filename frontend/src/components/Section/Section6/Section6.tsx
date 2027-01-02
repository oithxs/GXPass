import BoxFrame from '../../BoxFrame/BoxFrame';
import type { Badge } from '../../../types/card';
import '../Section5/Section5.css';
import './Section6.css';

type Section6Props = {
  badges: Badge[];
};

const Section6 = ({ badges }: Section6Props) => {
  if (badges.length === 0) return null;

  const sortedBadges = [...badges].sort((a, b) => {
    const dateA = a.date.slice(0, 10);
    const dateB = b.date.slice(0, 10);
    if (dateA !== dateB) return dateA < dateB ? 1 : -1;
    if (a.granted_at !== b.granted_at) {
      return a.granted_at < b.granted_at ? 1 : -1;
    }
    return b.id - a.id;
  });

  return (
    <BoxFrame>
      <section
        className="skills badge-history"
        aria-labelledby="badge-history-title"
      >
        <h2 id="badge-history-title" className="skills-title">
          Badge
        </h2>
        <div className="badge-history-list">
          {sortedBadges.map((badge) => (
            <article
              className="badge-history-item"
              key={`${badge.id}-${badge.granted_at}`}
            >
              <h3>{badge.name}</h3>
              <BadgeDate date={badge.date} />
              {badge.description && <p>{badge.description}</p>}
            </article>
          ))}
        </div>
      </section>
    </BoxFrame>
  );
};

const BadgeDate = ({ date }: { date: string }) => {
  const parsedDate = date
    ? new Date(`${date.slice(0, 10)}T00:00:00`)
    : null;

  return (
    <p className="badge-history-date">
      {parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toLocaleDateString('ja-JP')
        : '日付未設定'}
    </p>
  );
};

export default Section6;
