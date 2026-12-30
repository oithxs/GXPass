import Section6 from './Section6';
import type { Award } from '../../../types/card';

const awards: Award[] = [
  {
    id: 2,
    name: 'Community Contribution',
    description: 'For consistent support of the community.',
    date: '2025-11-10',
    granted_at: '2025-11-10T09:00:00Z',
  },
  {
    id: 1,
    name: 'Hackathon Excellence Award',
    description: 'Outstanding contribution to the annual hackathon.',
    date: '2026-04-01',
    granted_at: '2026-04-01T10:00:00Z',
  },
];

export default {
  title: 'Components/Section6',
  component: Section6,
};

export const WithAwards = () => <Section6 awards={awards} />;
export const Empty = () => <Section6 awards={[]} />;
