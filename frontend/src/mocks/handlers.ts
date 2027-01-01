import { http, HttpResponse } from 'msw';
import type { Badge } from '../types/card';

// QR のサンプル画像（バックエンドと同じ go-qrcode で作った 256×256 の PNG）
const SAMPLE_QR_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAABlBMVEX///8AAABVwtN+AAAB/ElEQVR42uyZMRKjMAxFP+PCpY/go/hmQG7GUXwEly48/B3JTgK7qbZCDGqSkNdo/PUlGTzxxBP/FwtJ1rg58sWSgLgjyDPeCwAwVaAF7r4kVgBhG3/YASS/isSiGTtmAchsEIh0BRO5Nc/dMEBy9QUNcb0loJqMbMBSAce8tB+ivTow/KGFPPuSXI2v9tNALg30iHI8UHvLU/th6RcHFiC9JKmQpxrEH2YniR9P8w6AK5h9Tq0fLHye1UsyTAHkJj9Vmkj6pEitraYABK6IlA9foOOBqpSWAGmjvaO+vVr9oR5q6xYAVZMg8zwMhCUdNGkCWFwRf9AmVJFcVZXyoEkLAIC0+qwqFM5z4DAFOBmmRx0FmeXYwrbjm+YtgGVoUs1cliB0M6cpQHLTiTvkpQbZ6HYgTWcDuT7QwiaNlUU3UR0PdC+lJUAOS4xB01R/mFrYPiK8DSDnJ+UEzL0lydejaC0AvbFmuAII4LMU2NFATABaS1Hs+9NYZQH6itYCsKi95eQo24H4g8TRq28BvHc9nR8C0eW5+wxLwGfvRuTJH1ZTQL88TC3wpX0oviTN095tAOj3UZtefPTtgH+t1fcBpAF/1ge99D25vRlABjjR5PCHQ2WZAIYm3y8Muj/gX9FeG3i/ASnjBleV9+MK1DbwxBNPnONPAAAA//9V/nFRTdq2iwAAAABJRU5ErkJggg==';

const badgeUsers = [
  { id: 1, user_name: 'tech-taro', display_name: 'テック太郎' },
  { id: 2, user_name: 'dev-hana', display_name: '開発花子' },
  { id: 3, user_name: 'sample-user', display_name: 'サンプルユーザー' },
];

let mockBadges = [
  {
    id: 1,
    name: 'ハッカソン優秀賞',
    description: '年次ハッカソンで優れた貢献をバッジとして授与します。',
    date: '2026-04-01',
    created_at: '2026-04-01T10:00:00Z',
    updated_at: '2026-04-01T10:00:00Z',
    recipients: [
      {
        id: 1,
        user_id: 1,
        user_name: 'tech-taro',
        display_name: 'テック太郎',
        granted_at: '2026-04-01T10:00:00Z',
      },
    ],
  },
];

const getBadgeHistory = (userName: string): Badge[] =>
  mockBadges.flatMap((badge) =>
    badge.recipients
      .filter((recipient) => recipient.user_name === userName)
      .map((recipient) => ({
        id: badge.id,
        name: badge.name,
        description: badge.description,
        date: badge.date,
        granted_at: recipient.granted_at,
      })),
  );

const mockBadgeSnapshots = new Map<string, Badge[]>(
  badgeUsers.map((user) => [user.user_name, getBadgeHistory(user.user_name)]),
);

export const handlers = [
  http.get('/api/v1/cards/:user_name', ({ params }) => {
    const { user_name } = params;

    return HttpResponse.json({
      user_info: {
        avatar_url:
          'https://avatars.githubusercontent.com/t/16250516?s=116&v=4',
        user_name: String(user_name),
        display_name: 'テック太郎',
        github_joined_at: '2020-01-01',
        bio: 'サンプルテキスト',
        company: 'テック企業',
        location: '日本、東京都',
        website: 'https://example.com',
        social_accounts: [
          { url: 'https://twitter.example.com/tech_taro' },
          { url: 'https://github.example.com/tech-taro' },
        ],
        is_self: true,
        is_update: true,
      },
      card_info: {
        alias_title: '静寂のナイトウォッチ',
        technical_level: 45,
        last_updated_at: '2026-02-17T14:30:00Z',
        stats: {
          repo_count: 25,
          total_char_count: 850000, // ← 修正
        },
        languages: [
          {
            name: 'TypeScript',
            char_count: 500000, // ← 修正
          },
          {
            name: 'Go',
            char_count: 650000, // ← 修正
          },
          { name: 'html', char_count: 300000 }, // ← 修正
        ],
        activity_score: 85,
        charm_score: 70,
      },
      badges: mockBadgeSnapshots.get(String(user_name)) ?? [],
    });
  }),

  http.post('/api/v1/cards/:id/update', async ({ params }) => {
    const { id } = params;

    await new Promise((resolve) =>
      setTimeout(resolve, (Math.random() * (15 - 10) + 10) * 1000),
    );

    const status = id === '1234567890';
    if (status) {
      mockBadgeSnapshots.set('tech-taro', getBadgeHistory('tech-taro'));
    }

    return HttpResponse.json({
      status,
    });
  }),

  // 本物の API（HandleGetQR）と同じく、QR を PNG 画像で返す
  // （https://gxpass.example.com/cards/tech-taro/ を読み取れるサンプル）
  http.get('/api/v1/cards/:user_name/qr', () => {
    const png = Uint8Array.from(atob(SAMPLE_QR_PNG_BASE64), (c) =>
      c.charCodeAt(0),
    );
    return new HttpResponse(png, {
      headers: { 'Content-Type': 'image/png' },
    });
  }),

  http.get('/api/v1/auth/me', () => {
    return HttpResponse.json({
      id: '1234567890',
      user_name: 'tech-taro',
      avatar_url: 'https://avatars.githubusercontent.com/t/16250516?s=116&v=4',
    });
  }),

  http.get('/api/v1/admin/badges', () => {
    return HttpResponse.json({ badges: mockBadges });
  }),

  http.post('/api/v1/admin/badges', async ({ request }) => {
    const body = (await request.json()) as {
      name: string;
      description: string;
      date: string;
    };
    const now = new Date().toISOString();
    const badge = {
      id: Math.max(0, ...mockBadges.map((item) => item.id)) + 1,
      ...body,
      created_at: now,
      updated_at: now,
      recipients: [],
    };
    mockBadges = [...mockBadges, badge];
    return HttpResponse.json(badge, { status: 201 });
  }),

  http.put('/api/v1/admin/badges/:id', async ({ params, request }) => {
    const badgeID = Number(params.id);
    const body = (await request.json()) as {
      name: string;
      description: string;
      date: string;
    };
    const badge = mockBadges.find((item) => item.id === badgeID);
    if (!badge)
      return HttpResponse.json(
        { error: 'バッジが見つかりません' },
        { status: 404 },
      );
    mockBadges = mockBadges.map((item) =>
      item.id === badgeID
        ? { ...item, ...body, updated_at: new Date().toISOString() }
        : item,
    );
    return HttpResponse.json({ status: true });
  }),

  http.delete('/api/v1/admin/badges/:id', ({ params }) => {
    const badgeID = Number(params.id);
    mockBadges = mockBadges.filter((item) => item.id !== badgeID);
    return HttpResponse.json({ status: true });
  }),

  http.get('/api/v1/admin/users', () => {
    return HttpResponse.json({ users: badgeUsers });
  }),

  http.post('/api/v1/admin/badges/:id/users/:user_id', ({ params }) => {
    const badgeID = Number(params.id);
    const userID = Number(params.user_id);
    const badge = mockBadges.find((item) => item.id === badgeID);
    const user = badgeUsers.find((item) => item.id === userID);
    if (!badge || !user)
      return HttpResponse.json(
        { error: 'バッジ枠またはユーザーが見つかりません' },
        { status: 404 },
      );
    if (badge.recipients.some((recipient) => recipient.user_id === userID)) {
      return HttpResponse.json(
        { error: 'このユーザーには既にバッジが付与されています' },
        { status: 409 },
      );
    }
    badge.recipients.push({
      id: Math.max(0, ...badge.recipients.map((item) => item.id)) + 1,
      user_id: user.id,
      user_name: user.user_name,
      display_name: user.display_name,
      granted_at: new Date().toISOString(),
    });
    return HttpResponse.json({ status: true });
  }),

  http.delete('/api/v1/admin/badges/:id/users/:user_id', ({ params }) => {
    const badgeID = Number(params.id);
    const userID = Number(params.user_id);
    const badge = mockBadges.find((item) => item.id === badgeID);
    if (!badge)
      return HttpResponse.json(
        { error: 'バッジが見つかりません' },
        { status: 404 },
      );
    badge.recipients = badge.recipients.filter(
      (item) => item.user_id !== userID,
    );
    return HttpResponse.json({ status: true });
  }),
];
