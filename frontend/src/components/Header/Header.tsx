import React from 'react';
import { Link } from 'react-router-dom';
import './Header.css';

export const Header: React.FC = () => {
  // ★ GitHubログイン用のリダイレクト関数を追加
  const handleGitHubLogin = () => {
    window.location.href = '/api/v1/auth/login';
  };

  return (
    <header className="header fixed-header">
      <div className="header-container">
        <Link to="/" className="header-logo" aria-label="GXPass トップページへ">
          <img src="/icon.png" alt="" className="logo-icon" />
          <span className="logo-placeholder">GXPass</span>
        </Link>
        <div className="header-nav">
          {/* ★ onClick を追加して関数を呼び出す */}
          <button
            className="login-button"
            onClick={handleGitHubLogin}
            style={{ cursor: 'pointer' }}
          >
            GitHubでログイン
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
