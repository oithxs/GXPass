import React from 'react';
import Header from '../../components/Header/Header';
import './Terms.css';

const Terms: React.FC = () => {
    return (
        <div className="terms-page-wrapper">
            <Header />
            <main className="terms-container">
                <h1 className="terms-title">利用規約</h1>
                <div className="terms-content">
                    <p>ここに利用規約の本文が入ります。</p>
                    <p>本サービス（GXPass）を利用することにより、利用規約に同意したものとみなされます。</p>
                    {/* 追加の規約内容をここに追加できます */}
                </div>
            </main>
            <footer className="top-footer">
                <p className="footer-license">Licensed under AGPLv3</p>
            </footer>
        </div>
    );
};

export default Terms;
