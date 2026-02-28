import React from 'react';
import Header from '../../components/Header/Header';
import './Privacy.css';

const Privacy: React.FC = () => {
    return (
        <div className="privacy-page-wrapper">
            <Header />
            <main className="privacy-container">
                <h1 className="privacy-title">プライバシーポリシー</h1>
                <div className="privacy-content">
                    <p>ここにプライバシーポリシーの本文が入ります。</p>
                    <p>本サービス（GXPass）における個人情報の取り扱いについては、本ポリシーの定めに従うものとします。</p>
                    {/* 追加のポリシー内容をここに追加できます */}
                </div>
            </main>
            <footer className="top-footer">
                <p className="footer-license">Licensed under AGPLv3</p>
            </footer>
        </div>
    );
};

export default Privacy;
