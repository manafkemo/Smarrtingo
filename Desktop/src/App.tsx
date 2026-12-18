import React, { useEffect, useState } from 'react';
import { DownloadCloud, RefreshCw, X } from 'lucide-react';
import { AppShell } from '@smarttingo/app/AppShell';
import { PlatformProvider, SmarttingoApi } from '@smarttingo/app/platform';
import {
  deleteMediaByKeyOrUrl,
  uploadImageToMedia,
} from '@smarttingo/app/utils/betterAuthClient';
import { api } from './api';
import {
  DesktopUpdateStatus,
  restartAppForUpdate,
  runStartupAutoUpdate,
} from './updater';

const desktopApi: SmarttingoApi = {
  ...api,
  uploadMedia: async (dataUrl: string, filename?: string) => {
    const state = await api.getAppState();
    return uploadImageToMedia(state.mcp, dataUrl, filename);
  },
  deleteMedia: async (keyOrUrl: string) => {
    const state = await api.getAppState();
    await deleteMediaByKeyOrUrl(state.mcp, keyOrUrl);
  },
};

export const App: React.FC = () => {
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus>({ phase: 'idle' });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runStartupAutoUpdate(setUpdateStatus);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <PlatformProvider api={desktopApi} platform="desktop" appLabel="Smarttingo Desktop">
      <AppShell />

      {!dismissed && updateStatus.phase !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 84,
            zIndex: 900,
            maxWidth: 340,
            background: 'var(--surface, #ffffff)',
            color: 'var(--text-strong, #0F5257)',
            border: '1px solid var(--border, rgba(15, 82, 87, 0.2))',
            borderRadius: 14,
            padding: '12px 14px',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.14)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'rgba(15, 82, 87, 0.12)',
              color: '#0F5257',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {updateStatus.phase === 'ready' ? (
              <RefreshCw size={17} />
            ) : (
              <DownloadCloud size={17} />
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {updateStatus.phase === 'ready'
                ? `Update v${updateStatus.version} ready`
                : `Updating to v${updateStatus.version}...`}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted, #5f7476)' }}>
              {updateStatus.phase === 'ready'
                ? 'Restart Smarttingo to apply the new release.'
                : updateStatus.progressPct !== null
                  ? `Downloading signed package (${updateStatus.progressPct}%)`
                  : 'Downloading signed package in background'}
            </div>
          </div>

          {updateStatus.phase === 'ready' && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => void restartAppForUpdate()}
            >
              Restart
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss update notification"
            onClick={() => setDismissed(true)}
            style={{ width: 26, height: 26 }}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </PlatformProvider>
  );
};
