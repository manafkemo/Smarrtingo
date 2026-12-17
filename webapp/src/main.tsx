import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppShell } from '@smarttingo/app/AppShell';
import { PlatformProvider } from '@smarttingo/app/platform';
import '@smarttingo/app/styles.css';
import { webApi } from './platform/webAdapter';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PlatformProvider api={webApi} platform="web" appLabel="Smarttingo Web">
      <AppShell />
    </PlatformProvider>
  </React.StrictMode>,
);
