import './App.css';
import { Routes, Route } from 'react-router-dom';
import Top from './pages/Top/Top';
import Card from './pages/Card/Card';
import Update from './pages/Update/Update';
import Terms from './pages/Terms/Terms';
import Privacy from './pages/Privacy/Privacy';
import AdminAwards from './pages/AdminAwards/AdminAwards';

function App() {
  return (
    <Routes>
      {/* トップページ：/ */}
      <Route path="/" element={<Top />} />

      {/* カードページ：/cards/{user_name}/ */}
      {/* :user_name とすることで、URLから名前を動的に取得できます */}
      <Route path="/cards/:user_name" element={<Card />} />

      {/* 更新画面ページ：/cards/{user_name}/update */}
      <Route path="/cards/:user_name/update" element={<Update />} />

      {/* 利用規約ページ：/terms */}
      <Route path="/terms" element={<Terms />} />

      {/* プライバシーポリシーページ：/privacy */}
      <Route path="/privacy" element={<Privacy />} />

      {/* バッジ管理ページ（API側で管理者権限を確認） */}
      <Route path="/admin/awards" element={<AdminAwards />} />
    </Routes>
  );
}

export default App;
