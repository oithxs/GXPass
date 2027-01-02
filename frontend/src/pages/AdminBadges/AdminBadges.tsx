import { useCallback, useEffect, useState } from 'react';
import './AdminBadges.css';

type Recipient = {
  id: number;
  user_id: number;
  user_name: string;
  display_name: string;
  granted_at: string;
};

type BadgeSlot = {
  id: number;
  name: string;
  description: string;
  date: string;
  recipients: Recipient[];
};

type BadgeUser = {
  id: number;
  user_name: string;
  display_name: string;
};

type BadgeListResponse = { badges: BadgeSlot[] };
type UserListResponse = { users: BadgeUser[] };

type AdminBadgesProps = {
  fetcher?: typeof fetch;
};

const MAX_USER_SUGGESTIONS = 8;
const isNonPcDevice = () =>
  /Android|iPhone|iPad|iPod|Mobile|Tablet|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  );

const getToday = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const readError = async (response: Response) => {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // Error responses without JSON use the HTTP status below.
  }
  return `リクエストに失敗しました（${response.status}）`;
};

const AdminBadgesPage = ({ fetcher }: AdminBadgesProps) => {
  const request = fetcher ?? fetch;
  const [badges, setBadges] = useState<BadgeSlot[]>([]);
  const [users, setUsers] = useState<BadgeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editingID, setEditingID] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getToday());
  const [selectedUserIDs, setSelectedUserIDs] = useState<
    Record<number, string>
  >({});
  const [userSearchTerms, setUserSearchTerms] = useState<
    Record<number, string>
  >({});
  const [openUserSearchID, setOpenUserSearchID] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    const [badgeResponse, userResponse] = await Promise.all([
      request('/api/v1/admin/badges'),
      request('/api/v1/admin/users'),
    ]);
    if (!badgeResponse.ok) throw new Error(await readError(badgeResponse));
    if (!userResponse.ok) throw new Error(await readError(userResponse));
    const badgeData = (await badgeResponse.json()) as BadgeListResponse;
    const userData = (await userResponse.json()) as UserListResponse;
    setBadges(badgeData.badges);
    setUsers(userData.users);
    setError(null);
  }, [request]);

  useEffect(() => {
    void Promise.resolve()
      .then(loadData)
      .catch((loadError: unknown) => {
        setError(
          loadError instanceof Error ? loadError.message : String(loadError),
        );
      })
      .finally(() => setLoading(false));
  }, [loadData]);

  const resetForm = () => {
    setEditingID(null);
    setName('');
    setDescription('');
    setDate(getToday());
  };

  const saveBadge = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const path = editingID
      ? `/api/v1/admin/badges/${editingID}`
      : '/api/v1/admin/badges';
    try {
      const response = await request(path, {
        method: editingID ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, date }),
      });
      if (!response.ok) throw new Error(await readError(response));
      resetForm();
      setMessage(
        editingID ? 'バッジ枠を更新しました。' : 'バッジ枠を作成しました。',
      );
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : String(saveError),
      );
    }
  };

  const deleteBadge = async (badgeID: number) => {
    if (
      !window.confirm(
        'バッジ枠と付与履歴を削除します。この操作は取り消せません。よろしいですか？',
      )
    ) {
      return;
    }
    setError(null);
    setMessage(null);
    try {
      const response = await request(`/api/v1/admin/badges/${badgeID}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await readError(response));
      setMessage('バッジ枠を削除しました。');
      await loadData();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : String(deleteError),
      );
    }
  };

  const grantBadge = async (badgeID: number) => {
    const selectedUserID = selectedUserIDs[badgeID] ?? '';
    if (!selectedUserID) {
      setError('付与対象ユーザーを選択してください。');
      return;
    }
    setError(null);
    setMessage(null);
    try {
      const response = await request(
        `/api/v1/admin/badges/${badgeID}/users/${selectedUserID}`,
        { method: 'POST' },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSelectedUserIDs((current) => ({ ...current, [badgeID]: '' }));
      setUserSearchTerms((current) => ({ ...current, [badgeID]: '' }));
      setOpenUserSearchID(null);
      setMessage('バッジを付与しました。');
      await loadData();
    } catch (grantError) {
      setError(
        grantError instanceof Error ? grantError.message : String(grantError),
      );
    }
  };

  const revokeBadge = async (
    badgeID: number,
    userID: number,
    badgeName: string,
    userName: string,
  ) => {
    if (
      !window.confirm(
        `@${userName} への「${badgeName}」の付与を取り消します。よろしいですか？`,
      )
    ) {
      return;
    }

    setError(null);
    setMessage(null);
    try {
      const response = await request(
        `/api/v1/admin/badges/${badgeID}/users/${userID}`,
        { method: 'DELETE' },
      );
      if (!response.ok) throw new Error(await readError(response));
      setMessage('バッジを取り消しました。');
      await loadData();
    } catch (revokeError) {
      setError(
        revokeError instanceof Error
          ? revokeError.message
          : String(revokeError),
      );
    }
  };

  const heading = (
    <header className="badge-admin__header">
      <p className="badge-admin__eyebrow">GX-Pass / 管理者ページ</p>
      <h1>バッジ管理</h1>
      <p>バッジ枠を作成し、ユーザーへのバッジの付与・取り消しを管理します。</p>
    </header>
  );

  if (loading) {
    return (
      <main className="badge-admin">
        <div className="badge-admin__inner">
          {heading}
          <p className="badge-admin__notice" role="status">
            バッジ管理情報を読み込んでいます...
          </p>
        </div>
      </main>
    );
  }

  if (error && badges.length === 0 && users.length === 0) {
    return (
      <main className="badge-admin">
        <div className="badge-admin__inner">
          {heading}
          <p
            className="badge-admin__notice badge-admin__notice--error"
            role="alert"
          >
            {error}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="badge-admin">
      <div className="badge-admin__inner">
        {heading}
        {error && (
          <p
            className="badge-admin__notice badge-admin__notice--error"
            role="alert"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            className="badge-admin__notice badge-admin__notice--success"
            role="status"
          >
            {message}
          </p>
        )}

        <section
          className="badge-admin__panel"
          aria-labelledby="badge-form-title"
        >
          <div className="badge-admin__panel-heading">
            <div>
              <h2 id="badge-form-title">
                {editingID ? 'バッジ枠を編集' : 'バッジ枠を作成'}
              </h2>
              <p>
                バッジ枠を作成した後、一覧から対象ユーザーへバッジを付与できます。
              </p>
            </div>
          </div>
          <form className="badge-admin__form" onSubmit={saveBadge}>
            <label className="badge-admin__field">
              <span>
                バッジ名 <span className="badge-admin__required">必須</span>
              </span>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例：年間最優秀賞"
              />
            </label>
            <label className="badge-admin__field">
              <span>
                付与日 <span className="badge-admin__required">必須</span>
              </span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label className="badge-admin__field badge-admin__field--full">
              <span>説明</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="バッジの内容や選考理由など"
                rows={3}
              />
            </label>
            <div className="badge-admin__form-actions">
              <button
                className="badge-admin__button badge-admin__button--primary"
                type="submit"
              >
                {editingID ? '変更を保存' : 'バッジ枠を作成'}
              </button>
              {editingID && (
                <button
                  className="badge-admin__button badge-admin__button--secondary"
                  type="button"
                  onClick={resetForm}
                >
                  編集をキャンセル
                </button>
              )}
            </div>
          </form>
        </section>

        <section
          className="badge-admin__panel"
          aria-labelledby="badge-list-title"
        >
          <div className="badge-admin__panel-heading badge-admin__panel-heading--list">
            <div>
              <h2 id="badge-list-title">バッジ枠一覧</h2>
              <p>枠ごとに付与済みユーザーを確認・管理できます。</p>
            </div>
            <span className="badge-admin__count">{badges.length} 件</span>
          </div>
          {badges.length === 0 ? (
            <div className="badge-admin__empty">
              <strong>バッジ枠はまだありません</strong>
              <p>上のフォームから最初のバッジ枠を作成してください。</p>
            </div>
          ) : (
            <div className="badge-admin__badge-list">
              {badges.map((badge) => {
                const availableUsers = users.filter(
                  (user) =>
                    !badge.recipients.some(
                      (recipient) => recipient.user_id === user.id,
                    ),
                );
                const searchTerm = (userSearchTerms[badge.id] ?? '')
                  .trim()
                  .toLocaleLowerCase();
                const matchingUsers = availableUsers.filter((user) =>
                  `${user.display_name} ${user.user_name}`
                    .toLocaleLowerCase()
                    .includes(searchTerm),
                );
                const userSuggestions = matchingUsers.slice(
                  0,
                  MAX_USER_SUGGESTIONS,
                );
                return (
                  <article className="badge-admin__badge" key={badge.id}>
                    <div className="badge-admin__badge-header">
                      <div>
                        <p className="badge-admin__date">
                          {badge.date
                            ? new Date(
                                `${badge.date}T00:00:00`,
                              ).toLocaleDateString('ja-JP')
                            : '付与日未設定'}
                        </p>
                        <h3>{badge.name}</h3>
                      </div>
                      <div className="badge-admin__badge-actions">
                        <button
                          className="badge-admin__button badge-admin__button--secondary"
                          type="button"
                          onClick={() => {
                            setEditingID(badge.id);
                            setName(badge.name);
                            setDescription(badge.description);
                            setDate(badge.date);
                          }}
                        >
                          編集
                        </button>
                        <button
                          className="badge-admin__button badge-admin__button--danger"
                          type="button"
                          onClick={() => void deleteBadge(badge.id)}
                        >
                          削除
                        </button>
                      </div>
                    </div>
                    {badge.description && (
                      <p className="badge-admin__description">
                        {badge.description}
                      </p>
                    )}
                    <div className="badge-admin__recipients-heading">
                      <h4>付与済みユーザー</h4>
                      <span>{badge.recipients.length} 人</span>
                    </div>
                    {badge.recipients.length === 0 ? (
                      <p className="badge-admin__muted">
                        まだ付与されていません。
                      </p>
                    ) : (
                      <div className="badge-admin__recipient-list">
                        {badge.recipients.map((recipient) => (
                          <div
                            className="badge-admin__recipient"
                            key={recipient.id}
                          >
                            <span>
                              <strong>
                                {recipient.display_name || recipient.user_name}
                              </strong>
                              <span className="badge-admin__username">
                                @{recipient.user_name}
                              </span>
                            </span>
                            <button
                              className="badge-admin__text-button"
                              type="button"
                              onClick={() =>
                                void revokeBadge(
                                  badge.id,
                                  recipient.user_id,
                                  badge.name,
                                  recipient.user_name,
                                )
                              }
                            >
                              取り消す
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="badge-admin__grant">
                      <div className="badge-admin__field">
                        <label htmlFor={`badge-user-search-${badge.id}`}>
                          付与対象ユーザー
                        </label>
                        <div
                          className="badge-admin__user-search"
                          onBlur={(event) => {
                            const nextTarget = event.relatedTarget;
                            if (
                              !(nextTarget instanceof HTMLElement) ||
                              !event.currentTarget.contains(nextTarget)
                            ) {
                              setOpenUserSearchID(null);
                            }
                          }}
                        >
                          <input
                            id={`badge-user-search-${badge.id}`}
                            type="search"
                            autoComplete="off"
                            placeholder="名前またはユーザー名で検索"
                            value={userSearchTerms[badge.id] ?? ''}
                            aria-expanded={openUserSearchID === badge.id}
                            aria-controls={`badge-user-suggestions-${badge.id}`}
                            onFocus={() => setOpenUserSearchID(badge.id)}
                            onChange={(event) => {
                              setUserSearchTerms((current) => ({
                                ...current,
                                [badge.id]: event.target.value,
                              }));
                              setSelectedUserIDs((current) => ({
                                ...current,
                                [badge.id]: '',
                              }));
                              setOpenUserSearchID(badge.id);
                            }}
                          />
                          {openUserSearchID === badge.id && (
                            <ul
                              className="badge-admin__user-suggestions"
                              id={`badge-user-suggestions-${badge.id}`}
                              aria-label="付与対象ユーザーの候補"
                            >
                              {userSuggestions.length > 0 ? (
                                userSuggestions.map((user) => (
                                  <li key={user.id}>
                                    <button
                                      className="badge-admin__user-suggestion"
                                      type="button"
                                      onClick={() => {
                                        setSelectedUserIDs((current) => ({
                                          ...current,
                                          [badge.id]: String(user.id),
                                        }));
                                        setUserSearchTerms((current) => ({
                                          ...current,
                                          [badge.id]: `${user.display_name || user.user_name} (@${user.user_name})`,
                                        }));
                                        setOpenUserSearchID(null);
                                      }}
                                    >
                                      {user.display_name || user.user_name} (@
                                      {user.user_name})
                                    </button>
                                  </li>
                                ))
                              ) : (
                                <li className="badge-admin__no-user-suggestions">
                                  該当するユーザーがいません。
                                </li>
                              )}
                            </ul>
                          )}
                        </div>
                        <span className="badge-admin__muted">
                          候補は最大{MAX_USER_SUGGESTIONS}
                          件です。名前またはユーザー名で絞り込めます。
                        </span>
                      </div>
                      <button
                        className="badge-admin__button badge-admin__button--primary"
                        type="button"
                        disabled={!selectedUserIDs[badge.id]}
                        onClick={() => void grantBadge(badge.id)}
                      >
                        バッジを付与
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

const AdminBadges = (props: AdminBadgesProps) => {
  if (isNonPcDevice()) {
    return (
      <main className="badge-admin">
        <div className="badge-admin__inner">
          <p className="badge-admin__notice" role="status">
            管理画面はPCからアクセスしてください。
          </p>
        </div>
      </main>
    );
  }

  return <AdminBadgesPage {...props} />;
};

export default AdminBadges;
