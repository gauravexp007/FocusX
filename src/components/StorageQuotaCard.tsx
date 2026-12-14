import React from 'react';
import { AlertTriangle, CheckCircle2, Database, FileText, HardDrive } from 'lucide-react';
import { formatStorageBytes, UserStorageSummary } from '../utils/documentBlobStore';

interface StorageQuotaCardProps {
  summary: UserStorageSummary;
  compact?: boolean;
  lightSurface?: boolean;
}

export const StorageQuotaCard: React.FC<StorageQuotaCardProps> = ({
  summary,
  compact = false,
  lightSurface = false,
}) => {
  const {
    usedBytes,
    availableBytes,
    quotaBytes,
    maxFileSizeBytes,
    percentUsed,
    documentsBytes,
    notesBytes,
    filesBytes,
    fileCount,
    status,
  } = summary;

  const docsPct = Math.min(100, (documentsBytes / quotaBytes) * 100);
  const notesPct = Math.min(100 - docsPct, (notesBytes / quotaBytes) * 100);
  const filesPct = Math.min(100 - docsPct - notesPct, (filesBytes / quotaBytes) * 100);

  // SVG Ring geometry
  const ringSize = compact ? 64 : 84;
  const strokeWidth = compact ? 7 : 8.5;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, percentUsed));
  const strokeDashoffset = circumference * (1 - clampedPct / 100);

  const ringStrokeColor =
    status === 'critical'
      ? '#E11D48'
      : status === 'warning'
        ? '#D97706'
        : '#006948';

  const containerCls = lightSurface
    ? 'rounded-2xl bg-[#FAF8FB] border border-black/[0.07] p-4'
    : 'rounded-2xl bg-[#F7F3F7]/90 dark:bg-[#191420]/90 border border-[#DFC2CA]/45 dark:border-[#342C3D] p-4 sm:p-5';

  const headingCls = lightSurface
    ? 'text-[#141218]'
    : 'text-[#1F1A1E] dark:text-[#F5EFF3]';

  const mutedCls = lightSurface
    ? 'text-[#6E6678]'
    : 'text-[#6B5A64] dark:text-[#A493AC]';

  const trackCls = lightSurface
    ? 'bg-[#E9E3EE]'
    : 'bg-[#E6DCE4] dark:bg-[#2A2233]';

  const statusMeta =
    status === 'critical'
      ? {
          Icon: AlertTriangle,
          label: 'Storage nearly full — remove older uploads to free space',
          cls: lightSurface
            ? 'text-[#BE123C]'
            : 'text-[#BE123C] dark:text-[#FDA4AF]',
        }
      : status === 'warning'
        ? {
            Icon: AlertTriangle,
            label: 'Approaching database storage limit',
            cls: lightSurface
              ? 'text-[#B45309]'
              : 'text-[#B45309] dark:text-[#FCD34D]',
          }
        : {
            Icon: CheckCircle2,
            label: `${formatStorageBytes(availableBytes)} available in your cloud space`,
            cls: lightSurface
              ? 'text-[#006948]'
              : 'text-[#006948] dark:text-[#58CD9B]',
          };

  const StatusIcon = statusMeta.Icon;

  return (
    <div className={containerCls} aria-label="Account database storage usage">
      <div className={`flex ${compact ? 'items-center gap-3.5' : 'flex-col sm:flex-row sm:items-center gap-4 sm:gap-5'}`}>
        {/* Graphical Circular Ring Gauge */}
        <div className="relative shrink-0 flex items-center justify-center self-center sm:self-auto">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="-rotate-90"
            role="img"
            aria-label={`${Math.round(clampedPct)}% of storage used`}
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              className={lightSurface ? 'text-[#E6DFEC]' : 'text-[#E5DBE4] dark:text-[#2C2436]'}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span
              className={`font-display font-bold tabular-nums leading-none ${
                compact ? 'text-xs' : 'text-base'
              } ${headingCls}`}
            >
              {Math.round(clampedPct)}%
            </span>
            <span className={`text-[9px] font-medium mt-0.5 ${mutedCls}`}>used</span>
          </div>
        </div>

        {/* Details & Multi-Segment Bar */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-[#006948] dark:text-[#58CD9B] shrink-0" />
              <span className={`text-xs sm:text-sm font-bold truncate ${headingCls}`}>
                Cloud Database Storage
              </span>
            </div>
            <div className={`text-xs font-semibold tabular-nums whitespace-nowrap ${headingCls}`}>
              {formatStorageBytes(usedBytes)}{' '}
              <span className={`font-normal ${mutedCls}`}>
                / {formatStorageBytes(quotaBytes)}
              </span>
            </div>
          </div>

          {/* Segmented Horizontal Capacity Bar */}
          <div
            className={`w-full h-2.5 rounded-full overflow-hidden flex ${trackCls}`}
            role="progressbar"
            aria-valuenow={Math.round(clampedPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {docsPct > 0 && (
              <div
                style={{ width: `${Math.max(1.5, docsPct)}%` }}
                className="h-full bg-[#006948] dark:bg-[#34D399] transition-all duration-500"
                title={`Documents & PDFs: ${formatStorageBytes(documentsBytes)}`}
              />
            )}
            {notesPct > 0 && (
              <div
                style={{ width: `${Math.max(1.5, notesPct)}%` }}
                className="h-full bg-[#A3265B] dark:bg-[#F472B6] transition-all duration-500"
                title={`Study Notes: ${formatStorageBytes(notesBytes)}`}
              />
            )}
            {filesPct > 0 && (
              <div
                style={{ width: `${Math.max(1.5, filesPct)}%` }}
                className="h-full bg-[#425FEC] dark:bg-[#818CF8] transition-all duration-500"
                title={`Images & Files: ${formatStorageBytes(filesBytes)}`}
              />
            )}
          </div>

          {/* Status line with explicit icon + text */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${statusMeta.cls}`}>
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{statusMeta.label}</span>
            </div>
            <div className={`inline-flex items-center gap-1.5 text-[11px] tabular-nums ${mutedCls}`}>
              <HardDrive className="w-3 h-3 shrink-0" />
              <span>Max {formatStorageBytes(maxFileSizeBytes)} per upload</span>
            </div>
          </div>

          {/* Category Breakdown Legend (shown in full profile view) */}
          {!compact && (
            <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t ${lightSurface ? 'border-black/[0.06]' : 'border-[#DFC2CA]/40 dark:border-[#342C3D]'} text-[11px] ${mutedCls}`}>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#006948] dark:bg-[#34D399] shrink-0" />
                Documents: <strong className={headingCls}>{formatStorageBytes(documentsBytes)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#A3265B] dark:bg-[#F472B6] shrink-0" />
                Notes: <strong className={headingCls}>{formatStorageBytes(notesBytes)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#425FEC] dark:bg-[#818CF8] shrink-0" />
                Other files: <strong className={headingCls}>{formatStorageBytes(filesBytes)}</strong>
              </span>
              <span className="inline-flex items-center gap-1 ml-auto tabular-nums">
                <FileText className="w-3 h-3 shrink-0" />
                {fileCount} {fileCount === 1 ? 'item' : 'items'} saved
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
