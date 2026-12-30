import BoxFrame from '../../BoxFrame/BoxFrame';
import type { Award } from '../../../types/card';
import '../Section5/Section5.css';
import './Section6.css';

type Section6Props = {
  awards: Award[];
};

const Section6 = ({ awards }: Section6Props) => {
  if (awards.length === 0) return null;

  const sortedAwards = [...awards].sort((a, b) => {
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
        className="skills award-history"
        aria-labelledby="award-history-title"
      >
        <h2 id="award-history-title" className="skills-title">
          称号 / Badge
        </h2>
        <div className="award-history-list">
          {sortedAwards.map((award) => (
            <article
              className="award-history-item"
              key={`${award.id}-${award.granted_at}`}
            >
              <h3>{award.name}</h3>
              <p className="award-history-date">
                {award.date
                  ? new Date(`${award.date}T00:00:00`).toLocaleDateString(
                      'ja-JP',
                    )
                  : '日付未設定'}
              </p>
              {award.description && <p>{award.description}</p>}
            </article>
          ))}
        </div>
      </section>
    </BoxFrame>
  );
};

export default Section6;
