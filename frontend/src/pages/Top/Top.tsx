import React from 'react';
import Header from '../../components/Header/Header';
import './Top.css';

const Top: React.FC = () => {
  // 中央ボタン用のログイン処理
  const handleGitHubLogin = (e: React.MouseEvent) => {
    e.preventDefault();
    window.location.href = '/api/v1/auth/login';
  };

  return (
    <div className="top-page-wrapper">
      {/* 修正したHeaderを呼び出す */}
      <Header />

      <main className="hero-section">
        <h1 className="product-title">GXPass</h1>

        <div className="message-area">
          <p className="main-message">
            君のコードが、
            <br className="mobile-only" />
            君の武器になる。
          </p>
          <p className="sub-message">
            GitHubでの活動、
            <br className="mobile-only" />
            君の技術力を見える形にしよう！
          </p>
        </div>

        <div
          className="button-container"
          style={{ marginTop: '30px', position: 'relative', zIndex: 10 }}
        >
          {/* 中央のメインボタン */}
          <button className="start-button" onClick={handleGitHubLogin}>
            GitHubで始める
          </button>

          <p className="agreement-text">
            サービスの利用を続けることにより、
            <a href="/terms" className="agreement-link">利用規約</a>と
            <a href="/privacy" className="agreement-link">プライバシーポリシー</a>に同意したものとみなします。
          </p>
        </div>
      </main>

      <footer className="top-footer">
        <div className="footer-links">
          <a href="/terms" className="footer-link">利用規約</a>
          <a href="/privacy" className="footer-link">プライバシーポリシー</a>
        </div>
        <p className="footer-license">Licensed under AGPLv3</p>
      </footer>
    </div>
  );
};

export default Top;
