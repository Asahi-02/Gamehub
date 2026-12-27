import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppErrorBoundary } from '@hub/game-sdk';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary appName="Guess Who">
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
