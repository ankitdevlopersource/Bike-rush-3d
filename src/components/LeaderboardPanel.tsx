import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Globe,
  RefreshCw,
  Trophy,
  UploadCloud,
  WifiOff,
} from 'lucide-react';
import { BIKES, MAP_ORDER, MAPS } from '../game/catalog';
import { fetchOnlineLeaderboard } from '../game/onlineService';
import {
  MapId,
  NetworkStatusSnapshot,
  OnlineLeaderboardEntry,
  SaveData,
} from '../game/types';
import { formatRaceTime } from './RacingHud';

interface LeaderboardPanelProps {
  save: SaveData;
  network: NetworkStatusSnapshot;
  onManualSync: () => Promise<void>;
  onBackupCloud: () => Promise<void>;
  onRestoreCloud: () => Promise<string | null>;
  onToggleManualOffline: (offline: boolean) => void;
}

type LeaderboardTab = 'local' | 'global' | 'weekly';

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  save,
  network,
  onManualSync,
  onBackupCloud,
  onRestoreCloud,
  onToggleManualOffline,
}) => {
  const [tab, setTab] = useState<LeaderboardTab>('local');
  const [mapFilter, setMapFilter] = useState<MapId | 'all'>('all');
  const [onlineRows, setOnlineRows] = useState<OnlineLeaderboardEntry[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [weekKey, setWeekKey] = useState<string>('');
  const [cloudFeedback, setCloudFeedback] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    if (tab === 'local') return;
    let cancelled = false;

    const loadOnline = async () => {
      setOnlineLoading(true);
      setOnlineError(null);
      if (network.effectiveMode !== 'online') {
        setOnlineRows([]);
        setOnlineError(network.reason);
        setOnlineLoading(false);
        return;
      }

      const res = await fetchOnlineLeaderboard({
        mapId: mapFilter,
        scope: tab === 'weekly' ? 'weekly' : 'all',
        customServerUrl: save.settings.onlineServerUrl,
      });
      if (cancelled) return;
      setOnlineLoading(false);
      if (!res.ok) {
        setOnlineRows([]);
        setOnlineError(res.error || 'Offline Mode active');
      } else {
        setOnlineRows(res.entries);
        if (res.weekKey) setWeekKey(res.weekKey);
      }
    };

    void loadOnline();
    return () => {
      cancelled = true;
    };
  }, [
    tab,
    mapFilter,
    network.effectiveMode,
    network.reason,
    network.lastSyncAt,
    save.settings.onlineServerUrl,
    refreshNonce,
  ]);

  const localRows = save.localLeaderboard
    .filter((r) => (mapFilter === 'all' ? true : r.mapId === mapFilter))
    .slice(0, 30);

  const getBikeName = (bikeId: string) =>
    BIKES.find((b) => b.id === bikeId)?.name ?? bikeId;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* Network & Cloud Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900 p-3.5">
        <div className="flex items-center gap-2.5">
          {network.effectiveMode === 'online' ? (
            <Globe className="h-5 w-5 text-emerald-400" />
          ) : (
            <WifiOff className="h-5 w-5 text-amber-400" />
          )}
          <div>
            <div className="flex items-center gap-2">
              <span
                data-testid="lb-network-mode"
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  network.effectiveMode === 'online'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
              >
                {network.effectiveMode === 'online' ? 'ONLINE MODE' : 'OFFLINE MODE'}
              </span>
              {network.pendingSyncCount > 0 && (
                <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono-num text-[11px] font-bold text-cyan-300">
                  {network.pendingSyncCount} Pending Sync
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400">{network.reason}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-toggle-offline-mode"
            onClick={() => onToggleManualOffline(!network.manualOffline)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
              network.manualOffline
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {network.manualOffline ? 'Go Online' : 'Manual Offline'}
          </button>

          <button
            type="button"
            data-testid="btn-sync-now"
            disabled={network.effectiveMode !== 'online' || network.isSyncing}
            onClick={async () => {
              await onManualSync();
              setRefreshNonce((n) => n + 1);
              setCloudFeedback('Sync check complete.');
            }}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${network.isSyncing ? 'animate-spin' : ''}`} />
            Sync Queue
          </button>

          <button
            type="button"
            onClick={async () => {
              await onBackupCloud();
              setCloudFeedback(
                network.effectiveMode === 'online'
                  ? 'Cloud profile backed up.'
                  : 'Profile backup queued — will sync automatically when online.'
              );
            }}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
          >
            <UploadCloud className="h-3.5 w-3.5 text-emerald-400" />
            Cloud Backup
          </button>

          <button
            type="button"
            disabled={network.effectiveMode !== 'online'}
            onClick={async () => {
              const msg = await onRestoreCloud();
              if (msg) setCloudFeedback(msg);
            }}
            className="rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Restore Cloud
          </button>
        </div>
      </div>

      {cloudFeedback && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/50 px-3 py-1.5 text-xs font-semibold text-cyan-200">
          {cloudFeedback}
        </div>
      )}

      {/* Mode Tabs + Track Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(
            [
              { id: 'local', label: 'Local Records (Offline)' },
              { id: 'global', label: 'Online Global' },
              { id: 'weekly', label: `Weekly${weekKey ? ` (${weekKey})` : ''}` },
            ] as Array<{ id: LeaderboardTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-lb-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                tab === t.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setMapFilter('all')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
              mapFilter === 'all'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
            }`}
          >
            All Tracks
          </button>
          {MAP_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setMapFilter(id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                mapFilter === id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
              }`}
            >
              {MAPS[id].name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard List */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-white/10 bg-slate-900 p-3">
        {tab === 'local' ? (
          localRows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
              <Trophy className="h-8 w-8 text-slate-600" />
              <div className="text-sm font-bold text-slate-300">
                No local race records yet
              </div>
              <div className="max-w-sm text-xs text-slate-500">
                Complete any race in Offline or Online mode to save your verified lap and race times locally on this device.
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {localRows.map((row, idx) => (
                <div
                  key={row.id}
                  data-testid="local-lb-row"
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-slate-950 px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num w-6 text-center font-extrabold text-amber-400">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-bold text-white">
                        {row.playerName} #{row.racingNumber}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {MAPS[row.mapId]?.name ?? row.mapId} · {getBikeName(row.bikeId)} · P{row.position}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-cyan-300">
                      {formatRaceTime(row.finishTimeSec)}
                    </div>
                    <div className="text-[10px] uppercase text-slate-500">
                      {row.mode}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : network.effectiveMode !== 'online' || onlineError ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
            <CloudOff className="h-8 w-8 text-amber-400" />
            <div className="text-sm font-bold text-white">
              Online Rankings Unavailable
            </div>
            <div className="max-w-md text-xs text-slate-400">
              {onlineError || network.reason}
            </div>
          </div>
        ) : onlineLoading && onlineRows.length === 0 ? (
          <div className="flex h-full items-center justify-center py-12 text-xs font-semibold text-slate-400">
            Loading verified online rankings...
          </div>
        ) : onlineRows.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
            <Cloud className="h-8 w-8 text-cyan-400" />
            <div className="text-sm font-bold text-white">
              No Online Records Yet
            </div>
            <div className="max-w-sm text-xs text-slate-400">
              No verified player runs exist on this track yet. Finish a race while online to post the first real record!
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {onlineRows.map((row, idx) => {
              const isMe = row.playerId === save.playerId;
              return (
                <div
                  key={row.id}
                  data-testid="online-lb-row"
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                    isMe
                      ? 'border-amber-400/40 bg-amber-500/10'
                      : 'border-white/5 bg-slate-950'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num w-6 text-center font-extrabold text-amber-400">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-bold text-white">
                        {row.playerName} #{row.racingNumber}
                        {isMe ? ' (YOU)' : ''}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {MAPS[row.mapId]?.name ?? row.mapId} · {getBikeName(row.bikeId)} · {row.laps}L
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-emerald-300">
                      {formatRaceTime(row.finishTimeSec)}
                    </div>
                    <div className="text-[10px] text-slate-500">{row.weekKey}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
