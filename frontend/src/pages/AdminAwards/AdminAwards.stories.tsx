import AdminAwards from './AdminAwards';

const users = [
  { id: 1, user_name: 'tech-taro', display_name: 'Tech Taro' },
  { id: 2, user_name: 'dev-hana', display_name: 'Dev Hana' },
];

const createMockFetcher = (
  initialAwards: object[],
  status = 200,
): typeof fetch => {
  let awards = structuredClone(initialAwards) as {
    id: number;
    name: string;
    description: string;
    date: string;
    recipients: {
      id: number;
      user_id: number;
      user_name: string;
      display_name: string;
      granted_at: string;
    }[];
  }[];

  const json = (body: unknown, responseStatus = 200) =>
    new Response(JSON.stringify(body), {
      status: responseStatus,
      headers: { 'Content-Type': 'application/json' },
    });

  return async (input, init) => {
    const path = String(input);
    const method = init?.method ?? 'GET';
    if (status !== 200)
      return json({ error: 'バッジ管理の権限がありません' }, status);
    if (path.endsWith('/admin/users')) return json({ users });
    if (path.endsWith('/admin/awards') && method === 'GET')
      return json({ awards });
    if (path.endsWith('/admin/awards') && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as {
        name: string;
        description: string;
        date: string;
      };
      awards = [...awards, { id: Date.now(), ...body, recipients: [] }];
      return json({ status: true }, 201);
    }

    const match = path.match(/\/admin\/awards\/(\d+)(?:\/users\/(\d+))?$/);
    if (!match) return json({ error: 'Not found' }, 404);
    const awardID = Number(match[1]);
    const userID = match[2] ? Number(match[2]) : undefined;
    const award = awards.find((item) => item.id === awardID);
    if (!award) return json({ error: 'Award not found' }, 404);

    if (match[2] && method === 'POST') {
      const user = users.find((item) => item.id === userID);
      if (!user) return json({ error: 'User not found' }, 404);
      award.recipients.push({
        id: Date.now(),
        user_id: user.id,
        user_name: user.user_name,
        display_name: user.display_name,
        granted_at: new Date().toISOString(),
      });
      return json({ status: true });
    }
    if (match[2] && method === 'DELETE') {
      award.recipients = award.recipients.filter(
        (item) => item.user_id !== userID,
      );
      return json({ status: true });
    }
    if (method === 'PUT') {
      const body = JSON.parse(String(init?.body)) as {
        name: string;
        description: string;
        date: string;
      };
      Object.assign(award, body);
      return json({ status: true });
    }
    if (method === 'DELETE') {
      awards = awards.filter((item) => item.id !== awardID);
      return json({ status: true });
    }
    return json({ error: 'Not found' }, 404);
  };
};

const activeAwards = [
  {
    id: 1,
    name: 'Hackathon Excellence Award',
    description: 'Outstanding contribution to the annual hackathon.',
    date: '2026-04-01',
    recipients: [
      {
        id: 1,
        user_id: 1,
        user_name: 'tech-taro',
        display_name: 'Tech Taro',
        granted_at: '2026-04-01T10:00:00Z',
      },
    ],
  },
];

const manageFetcher = createMockFetcher(activeAwards);
const emptyFetcher = createMockFetcher([]);
const unauthorizedFetcher = createMockFetcher([], 403);

export default {
  title: 'Pages/AdminAwards',
  component: AdminAwards,
};

export const ManageAwards = () => <AdminAwards fetcher={manageFetcher} />;

export const NoAwardSlots = () => <AdminAwards fetcher={emptyFetcher} />;

export const Unauthorized = () => <AdminAwards fetcher={unauthorizedFetcher} />;
