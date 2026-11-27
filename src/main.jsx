import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import App from './App.jsx';
import './index.css';

// ?app 이면 휴대폰용 앱 화면. 따로 내려받는 조각이라 메인 대시보드는 그 코드를 받지 않는다.
// 빌드할 때 VITE_DEFAULT_VIEW=app 이면 첫 화면이 앱 화면이고, ?dashboard 로 대시보드를 본다.
const MobileApp = lazy(() => import('./app/MobileApp.jsx'));
const params = new URLSearchParams(window.location.search);
const appMode = params.has('app') || (import.meta.env.VITE_DEFAULT_VIEW === 'app' && !params.has('dashboard'));

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {appMode ? (
      <Suspense fallback={null}>
        <MobileApp />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
