import { useCallback, useEffect, useState } from 'react';
import './AdminAwards.css';

type Recipient = {
  id: number;
  user_id: number;
  user_name: string;
  display_name: string;
  granted_at: string;
};

type AwardSlot = {
  id: number;
  name: string;
  description: string;
  date: string;
  recipients: Recipient[];
};

type AwardUser = {
  id: number;
  user_name: string;
  display_name: string;
};

type AwardListResponse = { awards: AwardSlot[] };
type UserListResponse = { users: AwardUser[] };

type AdminAwardsProps = {
  fetcher?: typeof fetch;
};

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

const AdminAwards = ({ fetcher }: AdminAwardsProps) => {
  const request = fetcher ?? fetch;
  const [awards, setAwards] = useState<AwardSlot[]>([]);
  const [users, setUsers] = useState<AwardUser[]>([]);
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

  const loadData = useCallback(async () => {
    const [awardResponse, userResponse] = await Promise.all([
      request('/api/v1/admin/awards'),
      request('/api/v1/admin/users'),
    ]);
    if (!awardResponse.ok) throw new Error(await readError(awardResponse));
    if (!userResponse.ok) throw new Error(await readError(userResponse));
    const awardData = (await awardResponse.json()) as AwardListResponse;
    const userData = (await userResponse.json()) as UserListResponse;
    setAwards(awardData.awards);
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

  const saveAward = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const path = editingID
      ? `/api/v1/admin/awards/${editingID}`
      : '/api/v1/admin/awards';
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

  const deleteAward = async (awardID: number) => {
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
      const response = await request(`/api/v1/admin/awards/${awardID}`, {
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

  const grantAward = async (awardID: number) => {
    const selectedUserID = selectedUserIDs[awardID] ?? '';
    if (!selectedUserID) {
      setError('付与対象ユーザーを選択してください。');
      return;
    }
    setError(null);
    setMessage(null);
    try {
      const response = await request(
        `/api/v1/admin/awards/${awardID}/users/${selectedUserID}`,
        { method: 'POST' },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSelectedUserIDs((current) => ({ ...current, [awardID]: '' }));
      setMessage('バッジを付与しました。');
      await loadData();
    } catch (grantError) {
      setError(
        grantError instanceof Error ? grantError.message : String(grantError),
      );
    }
  };

  const revokeAward = async (awardID: number, userID: number) => {
    setError(null);
    setMessage(null);
    try {
      const response = await request(
        `/api/v1/admin/awards/${awardID}/users/${userID}`,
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
    <header className="award-admin__header">
      <p className="award-admin__eyebrow">GX-Pass / 管理者ページ</p>
      <h1>バッジ管理</h1>
      <p>バッジ枠を作成し、ユーザーへのバッジの付与・取り消しを管理します。</p>
    </header>
  );

  if (loading) {
    return (
      <main className="award-admin">
        <div className="award-admin__inner">
          {heading}
          <p className="award-admin__notice" role="status">
            バッジ管理情報を読み込んでいます...
          </p>
        </div>
      </main>
    );
  }

  if (error && awards.length === 0 && users.length === 0) {
    return (
      <main className="award-admin">
        <div className="award-admin__inner">
          {heading}
          <p
            className="award-admin__notice award-admin__notice--error"
            role="alert"
          >
            {error}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="award-admin">
      <div className="award-admin__inner">
        {heading}
        {error && (
          <p
            className="award-admin__notice award-admin__notice--error"
            role="alert"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            className="award-admin__notice award-admin__notice--success"
            role="status"
          >
            {message}
          </p>
        )}

        <section
          className="award-admin__panel"
          aria-labelledby="award-form-title"
        >
          <div className="award-admin__panel-heading">
            <div>
              <h2 id="award-form-title">
                {editingID ? 'バッジ枠を編集' : 'バッジ枠を作成'}
              </h2>
              <p>
                バッジ枠を作成した後、一覧から対象ユーザーへバッジを付与できます。
              </p>
            </div>
          </div>
          <form className="award-admin__form" onSubmit={saveAward}>
            <label className="award-admin__field">
              <span>
                バッジ名 <span className="award-admin__required">必須</span>
              </span>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例：年間最優秀賞"
              />
            </label>
            <label className="award-admin__field">
              <span>
                付与日 <span className="award-admin__required">必須</span>
              </span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label className="award-admin__field award-admin__field--full">
              <span>説明</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="バッジの内容や選考理由など"
                rows={3}
              />
            </label>
            <div className="award-admin__form-actions">
              <button
                className="award-admin__button award-admin__button--primary"
                type="submit"
              >
                {editingID ? '変更を保存' : 'バッジ枠を作成'}
              </button>
              {editingID && (
                <button
                  className="award-admin__button award-admin__button--secondary"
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
          className="award-admin__panel"
          aria-labelledby="award-list-title"
        >
          <div className="award-admin__panel-heading award-admin__panel-heading--list">
            <div>
              <h2 id="award-list-title">バッジ枠一覧</h2>
              <p>枠ごとに付与済みユーザーを確認・管理できます。</p>
            </div>
            <span className="award-admin__count">{awards.length} 件</span>
          </div>
          {awards.length === 0 ? (
            <div className="award-admin__empty">
              <strong>バッジ枠はまだありません</strong>
              <p>上のフォームから最初のバッジ枠を作成してください。</p>
            </div>
          ) : (
            <div className="award-admin__award-list">
              {awards.map((award) => {
                const availableUsers = users.filter(
                  (user) =>
                    !award.recipients.some(
                      (recipient) => recipient.user_id === user.id,
                    ),
                );
                return (
                  <article className="award-admin__award" key={award.id}>
                    <div className="award-admin__award-header">
                      <div>
                        <p className="award-admin__date">
                          {award.date
                            ? new Date(
                                `${award.date}T00:00:00`,
                              ).toLocaleDateString('ja-JP')
                            : '付与日未設定'}
                        </p>
                        <h3>{award.name}</h3>
                      </div>
                      <div className="award-admin__award-actions">
                        <button
                          className="award-admin__button award-admin__button--secondary"
                          type="button"
                          onClick={() => {
                            setEditingID(award.id);
                            setName(award.name);
                            setDescription(award.description);
                            setDate(award.date);
                          }}
                        >
                          編集
                        </button>
                        <button
                          className="award-admin__button award-admin__button--danger"
                          type="button"
                          onClick={() => void deleteAward(award.id)}
                        >
                          削除
                        </button>
                      </div>
                    </div>
                    {award.description && (
                      <p className="award-admin__description">
                        {award.description}
                      </p>
                    )}
                    <div className="award-admin__recipients-heading">
                      <h4>付与済みユーザー</h4>
                      <span>{award.recipients.length} 人</span>
                    </div>
                    {award.recipients.length === 0 ? (
                      <p className="award-admin__muted">
                        まだ付与されていません。
                      </p>
                    ) : (
                      <div className="award-admin__recipient-list">
                        {award.recipients.map((recipient) => (
                          <div
                            className="award-admin__recipient"
                            key={recipient.id}
                          >
                            <span>
                              <strong>
                                {recipient.display_name || recipient.user_name}
                              </strong>
                              <span className="award-admin__username">
                                @{recipient.user_name}
                              </span>
                            </span>
                            <button
                              className="award-admin__text-button"
                              type="button"
                              onClick={() =>
                                void revokeAward(award.id, recipient.user_id)
                              }
                            >
                              取り消す
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="award-admin__grant">
                      <label className="award-admin__field">
                        <span>付与対象ユーザー</span>
                        <select
                          value={selectedUserIDs[award.id] ?? ''}
                          onChange={(event) =>
                            setSelectedUserIDs((current) => ({
                              ...current,
                              [award.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">ユーザーを選択してください</option>
                          {availableUsers.map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.display_name || user.user_name}（@
                              {user.user_name}）
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="award-admin__button award-admin__button--primary"
                        type="button"
                        disabled={!selectedUserIDs[award.id]}
                        onClick={() => void grantAward(award.id)}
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

export default AdminAwards;
