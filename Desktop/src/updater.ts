import { relaunch } from '@tauri-apps/plugin-process';
import { check, type DownloadEvent } from '@tauri-apps/plugin-updater';

export type DesktopUpdateStatus =
  | { phase: 'idle' }
  | { phase: 'downloading'; version: string; progressPct: number | null }
  | { phase: 'ready'; version: string };

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

/**
 * Checks GitHub Releases latest.json in the background on Desktop startup.
 * Fails silently offline or when running in browser fallback mode.
 */
export async function runStartupAutoUpdate(
  onStatus: (status: DesktopUpdateStatus) => void,
): Promise<void> {
  if (!isTauriRuntime()) return;

  try {
    const update = await check({ timeout: 10_000 });
    if (!update) return;

    let totalBytes = 0;
    let downloadedBytes = 0;
    onStatus({ phase: 'downloading', version: update.version, progressPct: 0 });

    await update.downloadAndInstall((evt: DownloadEvent) => {
      if (evt.event === 'Started') {
        totalBytes = evt.data.contentLength ?? 0;
        downloadedBytes = 0;
      } else if (evt.event === 'Progress') {
        downloadedBytes += evt.data.chunkLength;
        const pct =
          totalBytes > 0
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
        onStatus({ phase: 'downloading', version: update.version, progressPct: pct });
      } else if (evt.event === 'Finished') {
        onStatus({ phase: 'ready', version: update.version });
      }
    });

    onStatus({ phase: 'ready', version: update.version });
  } catch {
    // Silent offline/unavailable fallback — never block Local-First Desktop UX
  }
}

export async function restartAppForUpdate(): Promise<void> {
  if (!isTauriRuntime()) return;
  await relaunch();
}
