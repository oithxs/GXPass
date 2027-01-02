import Section6 from './Section6';
import type { Badge } from '../../../types/card';

const badges: Badge[] = [
  {
    id: 2,
    name: 'Community Contribution',
    description: 'For consistent support of the community.',
    date: '2025-11-10',
    granted_at: '2025-11-10T09:00:00Z',
  },
  {
    id: 1,
    name: 'Hackathon Excellence Badge',
    description: 'Outstanding contribution to the annual hackathon.',
    date: '2026-04-01',
    granted_at: '2026-04-01T10:00:00Z',
  },
];

export default {
  title: 'Components/Section6',
  component: Section6,
};

export const WithBadges = () => <Section6 badges={badges} />;
export const Empty = () => <Section6 badges={[]} />;
