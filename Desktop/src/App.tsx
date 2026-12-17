import React from 'react';
import { AppShell } from '@smarttingo/app/AppShell';
import { PlatformProvider, SmarttingoApi } from '@smarttingo/app/platform';
import {
  deleteMediaByKeyOrUrl,
  uploadImageToMedia,
} from '@smarttingo/app/utils/betterAuthClient';
import { api } from './api';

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
  return (
    <PlatformProvider api={desktopApi} platform="desktop" appLabel="Smarttingo Desktop">
      <AppShell />
    </PlatformProvider>
  );
};
