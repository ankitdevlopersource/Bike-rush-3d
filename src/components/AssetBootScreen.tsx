import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AssetProgressUpdate, AssetValidationReport } from '../game/assetManager';

interface AssetBootScreenProps {
  progress: AssetProgressUpdate;
  report: AssetValidationReport | null;
  onContinueAnyway: () => void;
}

export const AssetBootScreen: React.FC<AssetBootScreenProps> = ({
  progress,
  report,
  onContinueAnyway,
}) => {
  const hasMissing = Boolean(report && !report.ready);

  return (
    <div
      data-testid="asset-boot-screen"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 p-6 text-white"
    >
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
        <div className="text-center">
          <div className="font-display text-3xl font-bold italic tracking-wider text-amber-400">
            BIKE RUSH 3D
          </div>
          <div className="mt-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
            Offline Asset & Resource Initialization
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            Published by Ankit Yadav
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate font-medium text-slate-300">
              {progress.stageLabel}
            </span>
            <span className="font-mono-num font-bold text-amber-300">
              {progress.percent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-[width] duration-150"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Local Bundled Resources</span>
            <span className="font-mono-num">
              {progress.verified}/{progress.total} Verified
            </span>
          </div>
        </div>

        {hasMissing && report && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/50 p-3 text-xs text-amber-200">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              Resource Warning ({report.missingAssets.length} non-critical)
            </div>
            <p className="mt-1 text-[11px] text-amber-200/80">
              Missing: {report.missingAssets.join(', ')}. Core racing can continue safely offline.
            </p>
            <button
              type="button"
              onClick={onContinueAnyway}
              className="mt-2.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              Continue Offline
            </button>
          </div>
        )}

        {!hasMissing && report?.ready && (
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            All Offline Assets Ready
          </div>
        )}
      </div>
    </div>
  );
};
