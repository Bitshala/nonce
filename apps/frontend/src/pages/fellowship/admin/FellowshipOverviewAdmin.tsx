import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Tooltip,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, ChevronRight, Info } from 'lucide-react';
import { FellowshipPageLayout } from '../../../components/fellowship/FellowshipPageLayout';
import { fontFamilyMono } from '../../../components/fellowship/theme';
import fellowshipService from '../../../services/fellowshipService';
import {
  FellowshipKind,
  FellowshipStatus,
  FellowshipType,
} from '../../../types/fellowship';
import {
  formatFellowshipKind,
  formatFellowshipType,
} from '../../../utils/fellowshipFormat';
import {
  buildFellowshipOverview,
  type OverdueFellowship,
  type ReportPeriod,
} from '../../../utils/fellowshipOverview';
import { extractErrorMessage } from '../../../utils/errorUtils';

// Admin-only aggregate view of the fellowship program (#26). Everything is
// derived client-side from the same list endpoints the admin tables use; the
// rules live in utils/fellowshipOverview.ts.

const STATUS_LABELS: Record<FellowshipStatus, string> = {
  [FellowshipStatus.PENDING]: 'Pending',
  [FellowshipStatus.AWAITING_DOCUMENTS]: 'Awaiting docs',
  [FellowshipStatus.DOCUMENTS_IN_REVIEW]: 'Docs in review',
  [FellowshipStatus.DOCUMENTS_APPROVED]: 'Docs approved',
  [FellowshipStatus.ACTIVE]: 'Active',
  [FellowshipStatus.COMPLETED]: 'Completed',
};

const STATUS_COLORS: Record<FellowshipStatus, string> = {
  [FellowshipStatus.PENDING]: '#fbbf24',
  [FellowshipStatus.AWAITING_DOCUMENTS]: '#fbbf24',
  [FellowshipStatus.DOCUMENTS_IN_REVIEW]: '#fb923c',
  [FellowshipStatus.DOCUMENTS_APPROVED]: '#4ade80',
  [FellowshipStatus.ACTIVE]: '#4ade80',
  [FellowshipStatus.COMPLETED]: '#60a5fa',
};

const TRACK_COLORS: Record<FellowshipType, string> = {
  [FellowshipType.DEVELOPER]: '#fb923c',
  [FellowshipType.DESIGNER]: '#60a5fa',
  [FellowshipType.EDUCATOR]: '#a78bfa',
};

const KIND_COLORS: Record<FellowshipKind, string> = {
  [FellowshipKind.FELLOWSHIP]: '#a1a1aa',
  [FellowshipKind.STARTER_GRANT]: '#fbbf24',
};

const AVATAR_TINTS = [
  { bg: 'rgba(249,115,22,0.14)', color: '#fb923c' },
  { bg: 'rgba(96,165,250,0.14)', color: '#60a5fa' },
  { bg: 'rgba(74,222,128,0.14)', color: '#4ade80' },
  { bg: 'rgba(167,139,250,0.14)', color: '#a78bfa' },
  { bg: 'rgba(244,114,182,0.14)', color: '#f472b6' },
];

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const initials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const tintFor = (seed: string) =>
  AVATAR_TINTS[hash(seed) % AVATAR_TINTS.length];

const usdWhole = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const usdExact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatUsd = (amount: number): string =>
  Math.abs(amount - Math.round(amount)) < 0.005
    ? usdWhole.format(amount)
    : usdExact.format(amount);

const monthYear = ({ year, month }: ReportPeriod) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const plural = (n: number, singular: string, pluralWord = `${singular}s`) =>
  `${n} ${n === 1 ? singular : pluralWord}`;

const surfaceSx = {
  bgcolor: '#18181b',
  border: '1px solid #27272a',
  borderRadius: 2.5,
  overflow: 'hidden',
};

const monoSx = {
  fontFamily: fontFamilyMono,
  fontVariantNumeric: 'tabular-nums',
};

const InfoHint = ({ title }: { title: string }) => (
  <Tooltip
    title={title}
    arrow
    placement="top"
    enterTouchDelay={0}
    slotProps={{
      tooltip: {
        sx: {
          bgcolor: '#19191d',
          border: '1px solid #3f3f46',
          color: '#d4d4d8',
          fontSize: '0.75rem',
          lineHeight: 1.5,
          maxWidth: 300,
          px: 1.5,
          py: 1,
        },
      },
      arrow: { sx: { color: '#3f3f46' } },
    }}
  >
    <Box
      component="button"
      type="button"
      aria-label={title}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        p: 0,
        border: 0,
        bgcolor: 'transparent',
        color: '#52525b',
        cursor: 'help',
        transition: 'color 120ms ease',
        '&:hover, &:focus-visible': { color: '#a1a1aa', outline: 'none' },
      }}
    >
      <Info size={13} />
    </Box>
  </Tooltip>
);

const StatusDot = ({
  color,
  pulse = false,
}: {
  color: string;
  pulse?: boolean;
}) => (
  <Box
    component="span"
    sx={{
      display: 'inline-block',
      width: 7,
      height: 7,
      borderRadius: '50%',
      bgcolor: color,
      flexShrink: 0,
      ...(pulse ? { boxShadow: `0 0 0 3px ${color}24` } : {}),
    }}
  />
);

const MetricCell = ({
  label,
  value,
  hint,
  dotColor,
  pulseDot = false,
  info,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  dotColor: string;
  pulseDot?: boolean;
  info?: string;
}) => (
  <Box sx={{ bgcolor: '#18181b', px: 3, py: 2.5 }}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Typography
          sx={{
            color: '#a1a1aa',
            fontSize: '0.8rem',
            fontWeight: 500,
          }}
        >
          {label}
        </Typography>
        {info && <InfoHint title={info} />}
      </Box>
      <StatusDot color={dotColor} pulse={pulseDot} />
    </Box>
    <Typography
      sx={{
        ...monoSx,
        color: '#fafafa',
        fontWeight: 700,
        fontSize: '1.65rem',
        letterSpacing: '-0.02em',
        lineHeight: 1.2,
        mt: 1,
      }}
    >
      {value}
    </Typography>
    <Typography sx={{ color: '#71717a', fontSize: '0.78rem', mt: 0.75 }}>
      {hint}
    </Typography>
  </Box>
);

interface Segment {
  label: string;
  count: number;
  color: string;
}

const SegmentedBar = ({
  segments,
  total,
}: {
  segments: Segment[];
  total: number;
}) => {
  const active = segments.filter(s => s.count > 0);
  if (total === 0 || active.length === 0) {
    return (
      <Box
        sx={{
          height: 7,
          borderRadius: 99,
          bgcolor: '#27272a',
        }}
      />
    );
  }
  return (
    <Box
      sx={{
        display: 'flex',
        gap: '2px',
        height: 7,
        borderRadius: 99,
        overflow: 'hidden',
        bgcolor: '#27272a',
      }}
    >
      {active.map(seg => {
        const pct = Math.round((seg.count / total) * 100);
        return (
          <Tooltip
            key={seg.label}
            title={`${seg.label}: ${seg.count} (${pct}%)`}
            arrow
            placement="top"
          >
            <Box
              sx={{
                flexGrow: seg.count,
                flexBasis: 0,
                minWidth: 4,
                bgcolor: seg.color,
                transition: 'opacity 120ms ease',
                '&:hover': { opacity: 0.85 },
              }}
            />
          </Tooltip>
        );
      })}
    </Box>
  );
};

const SegmentLegend = ({ segments }: { segments: Segment[] }) => {
  const visible = segments.filter(s => s.count > 0);
  if (visible.length === 0) return null;
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: 2,
        rowGap: 0.75,
        mt: 1.5,
      }}
    >
      {visible.map(seg => (
        <Box
          key={seg.label}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}
        >
          <StatusDot color={seg.color} />
          <Typography sx={{ color: '#a1a1aa', fontSize: '0.76rem' }}>
            {seg.label}
          </Typography>
          <Typography
            sx={{
              ...monoSx,
              color: '#fafafa',
              fontSize: '0.76rem',
              fontWeight: 600,
            }}
          >
            {seg.count}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

const BreakdownList = ({
  rows,
  total,
}: {
  rows: { label: string; count: number; color: string }[];
  total: number;
}) => {
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      {rows.map(row => {
        const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
        const empty = row.count === 0;
        return (
          <Box key={row.label} sx={{ opacity: empty ? 0.45 : 1 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                mb: 0.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <StatusDot color={row.color} />
                <Typography sx={{ color: '#d4d4d8', fontSize: '0.82rem' }}>
                  {row.label}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                <Typography
                  sx={{
                    ...monoSx,
                    color: '#fafafa',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                  }}
                >
                  {row.count}
                </Typography>
                {total > 0 && (
                  <Typography
                    sx={{
                      ...monoSx,
                      color: '#71717a',
                      fontSize: '0.72rem',
                      minWidth: 32,
                      textAlign: 'right',
                    }}
                  >
                    {pct}%
                  </Typography>
                )}
              </Box>
            </Box>
            <Box
              sx={{
                height: 4,
                bgcolor: '#27272a',
                borderRadius: 99,
                overflow: 'hidden',
              }}
            >
              <Box
                sx={{
                  height: '100%',
                  width: empty ? 0 : `${(row.count / max) * 100}%`,
                  bgcolor: row.color,
                  borderRadius: 99,
                }}
              />
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};

const DisclosureToggle = ({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) => (
  <Box
    component="button"
    type="button"
    onClick={onToggle}
    aria-expanded={open}
    sx={{
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      px: 3,
      py: 1.35,
      bgcolor: 'transparent',
      border: 0,
      borderTop: '1px solid #27272a',
      color: '#a1a1aa',
      fontFamily: 'Inter, sans-serif',
      fontSize: '0.78rem',
      fontWeight: 500,
      cursor: 'pointer',
      transition: 'background-color 120ms ease, color 120ms ease',
      '&:hover': {
        bgcolor: 'rgba(255,255,255,0.03)',
        color: '#fafafa',
      },
    }}
  >
    <span>{label}</span>
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        transition: 'transform 160ms ease',
      }}
    >
      <ChevronDown size={15} />
    </Box>
  </Box>
);

const QueueRow = ({
  label,
  detail,
  count,
  dotColor,
  onClick,
}: {
  label: string;
  detail?: string;
  count: number;
  dotColor: string;
  onClick: () => void;
}) => (
  <Box
    component="button"
    type="button"
    onClick={onClick}
    sx={{
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 1.5,
      px: 2,
      py: 1.25,
      bgcolor: '#111113',
      border: '1px solid #27272a',
      borderRadius: 2,
      textAlign: 'left',
      cursor: 'pointer',
      fontFamily: 'Inter, sans-serif',
      transition: 'border-color 120ms ease, background-color 120ms ease',
      '&:hover': {
        borderColor: '#3f3f46',
        bgcolor: '#151518',
      },
    }}
  >
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        minWidth: 0,
      }}
    >
      <StatusDot color={dotColor} pulse />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            color: '#fafafa',
            fontSize: '0.84rem',
            fontWeight: 500,
            lineHeight: 1.3,
          }}
        >
          {label}
        </Typography>
        {detail && (
          <Typography sx={{ color: '#71717a', fontSize: '0.74rem', mt: 0.15 }}>
            {detail}
          </Typography>
        )}
      </Box>
    </Box>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        flexShrink: 0,
      }}
    >
      <Typography
        sx={{
          ...monoSx,
          color: '#fafafa',
          fontSize: '0.82rem',
          fontWeight: 600,
          bgcolor: '#27272a',
          px: 1,
          py: 0.2,
          borderRadius: 1.25,
        }}
      >
        {count}
      </Typography>
      <ChevronRight size={15} color="#71717a" />
    </Box>
  </Box>
);

const OverdueRow = ({ fellow }: { fellow: OverdueFellowship }) => {
  const [showAllMonths, setShowAllMonths] = useState(false);
  const tint = tintFor(fellow.fellowshipId);
  const maxVisible = 2;
  const visibleMonths = showAllMonths
    ? fellow.missing
    : fellow.missing.slice(0, maxVisible);
  const hiddenCount = fellow.missing.length - visibleMonths.length;

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        px: 3,
        py: 1.5,
        borderTop: '1px solid #27272a',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          minWidth: 180,
          flex: '1 1 180px',
        }}
      >
        <Box
          sx={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            bgcolor: tint.bg,
            color: tint.color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.72rem',
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {initials(fellow.fellowName)}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            noWrap
            sx={{
              color: '#fafafa',
              fontSize: '0.86rem',
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            {fellow.fellowName}
          </Typography>
          <Typography
            noWrap
            sx={{ color: '#71717a', fontSize: '0.75rem', mt: 0.15 }}
          >
            {fellow.project ?? 'No project name'} ·{' '}
            {STATUS_LABELS[fellow.status]}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
        {visibleMonths.map(p => (
          <Chip
            key={`${p.year}-${p.month}`}
            label={monthYear(p)}
            size="small"
            sx={{
              ...monoSx,
              height: 22,
              fontSize: '0.71rem',
              bgcolor: 'rgba(248,113,113,0.1)',
              color: '#fca5a5',
              border: '1px solid rgba(248,113,113,0.24)',
            }}
          />
        ))}
        {hiddenCount > 0 && (
          <Chip
            label={`+${hiddenCount} more`}
            size="small"
            onClick={() => setShowAllMonths(true)}
            sx={{
              ...monoSx,
              height: 22,
              fontSize: '0.71rem',
              bgcolor: '#27272a',
              color: '#a1a1aa',
              border: '1px solid #3f3f46',
              cursor: 'pointer',
              '&:hover': { bgcolor: '#3f3f46', color: '#fafafa' },
            }}
          />
        )}
      </Box>
    </Box>
  );
};

const CardHeaderLink = ({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) => (
  <Box
    component="button"
    type="button"
    onClick={onClick}
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.25,
      p: 0,
      bgcolor: 'transparent',
      border: 0,
      color: '#a1a1aa',
      fontFamily: 'Inter, sans-serif',
      fontSize: '0.78rem',
      fontWeight: 500,
      cursor: 'pointer',
      transition: 'color 120ms ease',
      '&:hover': { color: '#fb923c' },
    }}
  >
    <span>{label}</span>
    <ChevronRight size={14} />
  </Box>
);

type BreakdownTab = 'status' | 'track' | 'kind';

const OVERDUE_PREVIEW_LIMIT = 4;

const FellowshipOverviewAdmin = () => {
  const navigate = useNavigate();
  const [showFunnelDetail, setShowFunnelDetail] = useState(false);
  const [showFellowshipBreakdown, setShowFellowshipBreakdown] = useState(false);
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('status');
  const [showAllOverdue, setShowAllOverdue] = useState(false);

  // Keyed under the same list prefixes that fellowshipHooks mutations
  // invalidate, so approving a report, reviewing an application, or updating a
  // fellowship refreshes the overview instead of waiting out staleTime.
  const fellowshipsQuery = useQuery({
    queryKey: ['fellowships', 'list', 'all'],
    queryFn: () => fellowshipService.fetchAllFellowships({}),
  });
  const applicationsQuery = useQuery({
    queryKey: ['fellowship-applications', 'list', 'all'],
    queryFn: () => fellowshipService.fetchAllApplications({}),
  });
  const reportsQuery = useQuery({
    queryKey: ['fellowship-reports', 'list', 'all'],
    queryFn: () => fellowshipService.fetchAllReports({}),
  });

  const isError =
    fellowshipsQuery.isError ||
    applicationsQuery.isError ||
    reportsQuery.isError;
  const isLoading =
    !isError &&
    (fellowshipsQuery.isLoading ||
      applicationsQuery.isLoading ||
      reportsQuery.isLoading);
  const error =
    fellowshipsQuery.error ?? applicationsQuery.error ?? reportsQuery.error;
  const isFetching =
    fellowshipsQuery.isFetching ||
    applicationsQuery.isFetching ||
    reportsQuery.isFetching;

  const refetch = () => {
    if (fellowshipsQuery.isError) void fellowshipsQuery.refetch();
    if (applicationsQuery.isError) void applicationsQuery.refetch();
    if (reportsQuery.isError) void reportsQuery.refetch();
  };

  const overview = useMemo(
    () =>
      fellowshipsQuery.data && applicationsQuery.data && reportsQuery.data
        ? buildFellowshipOverview(
            fellowshipsQuery.data,
            applicationsQuery.data,
            reportsQuery.data
          )
        : null,
    [fellowshipsQuery.data, applicationsQuery.data, reportsQuery.data]
  );

  const payoutInfo = overview
    ? `Derived from monthly report approvals (approved = paid, submitted = pending at each fellowship's monthly stipend). Actual payments aren't recorded in-app.${
        overview.payouts.reportsWithoutAmount > 0
          ? ` ${plural(overview.payouts.reportsWithoutAmount, 'report')} belong to fellowships with no monthly amount and add $0.`
          : ''
      }`
    : undefined;

  const activeCount = overview
    ? overview.fellowships.byStatus[FellowshipStatus.ACTIVE]
    : 0;
  const completedCount = overview
    ? overview.fellowships.byStatus[FellowshipStatus.COMPLETED]
    : 0;
  const onboardingCount = overview
    ? overview.fellowships.total - activeCount - completedCount
    : 0;
  const docsInReviewCount = overview
    ? overview.fellowships.byStatus[FellowshipStatus.DOCUMENTS_IN_REVIEW]
    : 0;

  const reviewQueue = overview
    ? [
        ...(overview.compliance.awaitingReview > 0
          ? [
              {
                key: 'reports',
                label: 'Reports awaiting review',
                detail: `${formatUsd(overview.payouts.pendingUsd)} pending payout`,
                count: overview.compliance.awaitingReview,
                dotColor: '#fbbf24',
                path: '/admin/fellowships/reports',
              },
            ]
          : []),
        ...(overview.funnel.inReview > 0
          ? [
              {
                key: 'applications',
                label: 'Applications in review',
                detail:
                  overview.funnel.changesRequested > 0
                    ? `${overview.funnel.changesRequested} with changes requested`
                    : undefined,
                count: overview.funnel.inReview,
                dotColor: '#fb923c',
                path: '/admin/fellowships/applications',
              },
            ]
          : []),
        ...(docsInReviewCount > 0
          ? [
              {
                key: 'documents',
                label: 'Documents awaiting review',
                detail: 'Contract & tax forms uploaded',
                count: docsInReviewCount,
                dotColor: '#fbbf24',
                path: '/admin/fellowships',
              },
            ]
          : []),
      ]
    : [];

  const overdueFellowships = overview?.compliance.overdueFellowships ?? [];
  const visibleOverdue = showAllOverdue
    ? overdueFellowships
    : overdueFellowships.slice(0, OVERDUE_PREVIEW_LIMIT);
  const hiddenOverdueCount = overdueFellowships.length - visibleOverdue.length;

  const openAttentionItems =
    reviewQueue.reduce((sum, item) => sum + item.count, 0) +
    (overview?.compliance.overdueReports ?? 0);

  const funnelSegments: Segment[] = overview
    ? [
        {
          label: 'Accepted',
          count: overview.funnel.accepted,
          color: '#4ade80',
        },
        {
          label: 'In review',
          count: overview.funnel.inReview,
          color: '#fbbf24',
        },
        {
          label: 'Changes',
          count: overview.funnel.changesRequested,
          color: '#fb923c',
        },
        {
          label: 'Rejected',
          count: overview.funnel.rejected,
          color: '#71717a',
        },
      ]
    : [];

  const fellowshipSummarySegments: Segment[] = [
    { label: 'Active', count: activeCount, color: '#4ade80' },
    { label: 'Onboarding', count: onboardingCount, color: '#fbbf24' },
    { label: 'Completed', count: completedCount, color: '#60a5fa' },
  ];

  const fellowshipBreakdownRows = useMemo(() => {
    if (!overview) return [];
    if (breakdownTab === 'status') {
      return Object.values(FellowshipStatus).map(s => ({
        label: STATUS_LABELS[s],
        count: overview.fellowships.byStatus[s],
        color: STATUS_COLORS[s],
      }));
    }
    if (breakdownTab === 'track') {
      return Object.values(FellowshipType).map(t => ({
        label: formatFellowshipType(t),
        count: overview.fellowships.byType[t],
        color: TRACK_COLORS[t],
      }));
    }
    return Object.values(FellowshipKind).map(k => ({
      label: formatFellowshipKind(k),
      count: overview.fellowships.byKind[k],
      color: KIND_COLORS[k],
    }));
  }, [overview, breakdownTab]);

  return (
    <FellowshipPageLayout
      title="Overview"
      subtitle="Program health, payouts, and items awaiting action."
      badge="Admin"
      hideIcon
    >
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
          <CircularProgress sx={{ color: '#fb923c' }} />
        </Box>
      )}

      {isError && (
        <Alert
          severity="error"
          sx={{ maxWidth: 1320 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              Retry
            </Button>
          }
        >
          Couldn't load the overview: {extractErrorMessage(error)}
        </Alert>
      )}

      {overview && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2.5,
            maxWidth: 1320,
          }}
        >
          {/* Tier 1: Executive summary strip */}
          <Box
            sx={{
              border: '1px solid #27272a',
              borderRadius: 2.5,
              overflow: 'hidden',
              bgcolor: '#27272a',
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: '1fr 1fr',
                lg: 'repeat(4, 1fr)',
              },
              gap: '1px',
            }}
          >
            <MetricCell
              label="Active fellowships"
              value={activeCount}
              hint={`${overview.fellowships.total} total · ${completedCount} completed`}
              dotColor={activeCount > 0 ? '#4ade80' : '#52525b'}
            />
            <MetricCell
              label="Paid out"
              value={formatUsd(overview.payouts.paidUsd)}
              hint={`${plural(overview.payouts.paidReports, 'approved report')}`}
              dotColor={overview.payouts.paidUsd > 0 ? '#4ade80' : '#52525b'}
              info={payoutInfo}
            />
            <MetricCell
              label="Pending payout"
              value={formatUsd(overview.payouts.pendingUsd)}
              hint={
                overview.payouts.pendingReports > 0
                  ? `${plural(overview.payouts.pendingReports, 'report')} awaiting review`
                  : 'No reports pending'
              }
              dotColor={
                overview.payouts.pendingReports > 0 ? '#fbbf24' : '#52525b'
              }
              pulseDot={overview.payouts.pendingReports > 0}
            />
            <MetricCell
              label="Overdue reports"
              value={overview.compliance.overdueReports}
              hint={
                overview.compliance.overdueReports > 0
                  ? `across ${plural(overdueFellowships.length, 'fellowship')}`
                  : 'All fellowships up to date'
              }
              dotColor={
                overview.compliance.overdueReports > 0 ? '#f87171' : '#4ade80'
              }
              pulseDot={overview.compliance.overdueReports > 0}
            />
          </Box>

          {/* Tier 2: Action center (left) + Pipeline & Program (right) */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '7fr 5fr' },
              gap: 2.5,
              alignItems: 'start',
            }}
          >
            {/* Primary operational card: Needs attention */}
            <Box sx={surfaceSx}>
              <Box
                sx={{
                  px: 3,
                  py: 2.25,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  borderBottom: '1px solid #27272a',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography
                    sx={{
                      color: '#fafafa',
                      fontSize: '0.95rem',
                      fontWeight: 600,
                    }}
                  >
                    Needs attention
                  </Typography>
                  <InfoHint title="Items waiting on admin review plus fellowships missing a monthly report for an ended contract month (rejected reports count as missing)." />
                </Box>
                <Chip
                  size="small"
                  label={
                    openAttentionItems > 0
                      ? `${plural(openAttentionItems, 'item')}`
                      : 'All clear'
                  }
                  sx={{
                    ...monoSx,
                    height: 22,
                    fontSize: '0.72rem',
                    ...(openAttentionItems > 0
                      ? {
                          bgcolor: 'rgba(251,191,36,0.1)',
                          color: '#fbbf24',
                          border: '1px solid rgba(251,191,36,0.28)',
                        }
                      : {
                          bgcolor: 'rgba(74,222,128,0.1)',
                          color: '#4ade80',
                          border: '1px solid rgba(74,222,128,0.28)',
                        }),
                  }}
                />
              </Box>

              {openAttentionItems === 0 ? (
                <Box
                  sx={{
                    px: 3,
                    py: 5,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 1,
                  }}
                >
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      bgcolor: 'rgba(74,222,128,0.1)',
                      border: '1px solid rgba(74,222,128,0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#4ade80',
                    }}
                  >
                    <CheckCircle2 size={18} />
                  </Box>
                  <Typography
                    sx={{
                      color: '#fafafa',
                      fontSize: '0.9rem',
                      fontWeight: 600,
                    }}
                  >
                    Everything is caught up
                  </Typography>
                  <Typography sx={{ color: '#71717a', fontSize: '0.8rem' }}>
                    No reports, applications, documents, or overdue filings need
                    action.
                  </Typography>
                </Box>
              ) : (
                <Box>
                  {reviewQueue.length > 0 && (
                    <Box
                      sx={{
                        px: 3,
                        py: 2,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                        ...(overdueFellowships.length > 0
                          ? { borderBottom: '1px solid #27272a' }
                          : {}),
                      }}
                    >
                      <Typography
                        sx={{
                          color: '#71717a',
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: 0.6,
                          mb: 0.25,
                        }}
                      >
                        Review queue
                      </Typography>
                      {reviewQueue.map(item => (
                        <QueueRow
                          key={item.key}
                          label={item.label}
                          detail={item.detail}
                          count={item.count}
                          dotColor={item.dotColor}
                          onClick={() => navigate(item.path)}
                        />
                      ))}
                    </Box>
                  )}

                  {overdueFellowships.length > 0 && (
                    <Box>
                      <Box
                        sx={{
                          px: 3,
                          pt: 2,
                          pb: 1.25,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Typography
                          sx={{
                            color: '#71717a',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            textTransform: 'uppercase',
                            letterSpacing: 0.6,
                          }}
                        >
                          Overdue reports
                        </Typography>
                        <Typography
                          sx={{
                            ...monoSx,
                            color: '#71717a',
                            fontSize: '0.74rem',
                          }}
                        >
                          {plural(overdueFellowships.length, 'fellow')} ·{' '}
                          {plural(overview.compliance.overdueReports, 'month')}
                        </Typography>
                      </Box>

                      {visibleOverdue.map(fellow => (
                        <OverdueRow key={fellow.fellowshipId} fellow={fellow} />
                      ))}

                      {(hiddenOverdueCount > 0 || showAllOverdue) && (
                        <DisclosureToggle
                          label={
                            showAllOverdue
                              ? 'Show fewer overdue fellows'
                              : `Show ${plural(hiddenOverdueCount, 'more overdue fellow')}`
                          }
                          open={showAllOverdue}
                          onToggle={() => setShowAllOverdue(v => !v)}
                        />
                      )}
                    </Box>
                  )}
                </Box>
              )}
            </Box>

            {/* Secondary right column: Applications + Fellowships summaries */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {/* Applications card */}
              <Box sx={surfaceSx}>
                <Box sx={{ px: 3, pt: 2.25, pb: 2.25 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      mb: 2,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography
                        sx={{
                          color: '#fafafa',
                          fontSize: '0.95rem',
                          fontWeight: 600,
                        }}
                      >
                        Applications
                      </Typography>
                      <InfoHint title="Acceptance rate is accepted / (accepted + rejected). Draft applications are not counted." />
                    </Box>
                    <CardHeaderLink
                      label="View all"
                      onClick={() =>
                        navigate('/admin/fellowships/applications')
                      }
                    />
                  </Box>

                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 2,
                      mb: 2,
                    }}
                  >
                    <Box>
                      <Typography
                        sx={{
                          ...monoSx,
                          color: '#fafafa',
                          fontSize: '1.45rem',
                          fontWeight: 700,
                          lineHeight: 1.2,
                        }}
                      >
                        {overview.funnel.acceptanceRate === null
                          ? '—'
                          : `${Math.round(overview.funnel.acceptanceRate * 100)}%`}
                      </Typography>
                      <Typography
                        sx={{ color: '#71717a', fontSize: '0.76rem', mt: 0.4 }}
                      >
                        {overview.funnel.acceptanceRate === null
                          ? 'Acceptance rate'
                          : `Accepted (${overview.funnel.accepted}/${overview.funnel.accepted + overview.funnel.rejected} decided)`}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography
                        sx={{
                          ...monoSx,
                          color: '#fafafa',
                          fontSize: '1.45rem',
                          fontWeight: 700,
                          lineHeight: 1.2,
                        }}
                      >
                        {overview.funnel.submitted}
                      </Typography>
                      <Typography
                        sx={{ color: '#71717a', fontSize: '0.76rem', mt: 0.4 }}
                      >
                        Total submitted
                      </Typography>
                    </Box>
                  </Box>

                  <SegmentedBar
                    segments={funnelSegments}
                    total={overview.funnel.submitted}
                  />
                  <SegmentLegend segments={funnelSegments} />
                </Box>

                <DisclosureToggle
                  label="Stage breakdown"
                  open={showFunnelDetail}
                  onToggle={() => setShowFunnelDetail(v => !v)}
                />
                <Collapse in={showFunnelDetail}>
                  <Box
                    sx={{
                      bgcolor: '#111113',
                      borderTop: '1px solid #27272a',
                      px: 3,
                      py: 2.25,
                    }}
                  >
                    <BreakdownList
                      total={overview.funnel.submitted}
                      rows={[
                        {
                          label: 'In review',
                          count: overview.funnel.inReview,
                          color: '#fbbf24',
                        },
                        {
                          label: 'Changes requested',
                          count: overview.funnel.changesRequested,
                          color: '#fb923c',
                        },
                        {
                          label: 'Accepted',
                          count: overview.funnel.accepted,
                          color: '#4ade80',
                        },
                        {
                          label: 'Rejected',
                          count: overview.funnel.rejected,
                          color: '#71717a',
                        },
                      ]}
                    />
                  </Box>
                </Collapse>
              </Box>

              {/* Fellowships composition card (Status, Track, Kind grouped) */}
              <Box sx={surfaceSx}>
                <Box sx={{ px: 3, pt: 2.25, pb: 2.25 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      mb: 2,
                    }}
                  >
                    <Typography
                      sx={{
                        color: '#fafafa',
                        fontSize: '0.95rem',
                        fontWeight: 600,
                      }}
                    >
                      Fellowships
                    </Typography>
                    <CardHeaderLink
                      label="Manage"
                      onClick={() => navigate('/admin/fellowships')}
                    />
                  </Box>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 1,
                      mb: 2,
                    }}
                  >
                    <Typography
                      sx={{
                        ...monoSx,
                        color: '#fafafa',
                        fontSize: '1.45rem',
                        fontWeight: 700,
                        lineHeight: 1.2,
                      }}
                    >
                      {overview.fellowships.total}
                    </Typography>
                    <Typography sx={{ color: '#71717a', fontSize: '0.78rem' }}>
                      {overview.fellowships.total === 1
                        ? 'fellowship'
                        : 'fellowships'}{' '}
                      across all tracks
                    </Typography>
                  </Box>

                  <SegmentedBar
                    segments={fellowshipSummarySegments}
                    total={overview.fellowships.total}
                  />
                  <SegmentLegend segments={fellowshipSummarySegments} />
                </Box>

                <DisclosureToggle
                  label="Breakdowns by status, track & kind"
                  open={showFellowshipBreakdown}
                  onToggle={() => setShowFellowshipBreakdown(v => !v)}
                />
                <Collapse in={showFellowshipBreakdown}>
                  <Box
                    sx={{
                      bgcolor: '#111113',
                      borderTop: '1px solid #27272a',
                      px: 3,
                      py: 2.25,
                    }}
                  >
                    <Box
                      role="tablist"
                      aria-label="Fellowship breakdown dimension"
                      sx={{
                        display: 'inline-flex',
                        p: 0.4,
                        bgcolor: '#18181b',
                        border: '1px solid #27272a',
                        borderRadius: 1.75,
                        gap: 0.4,
                        mb: 2,
                      }}
                    >
                      {(
                        [
                          { id: 'status', label: 'Status' },
                          { id: 'track', label: 'Track' },
                          { id: 'kind', label: 'Kind' },
                        ] as const
                      ).map(tab => {
                        const active = breakdownTab === tab.id;
                        return (
                          <Box
                            key={tab.id}
                            component="button"
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setBreakdownTab(tab.id)}
                            sx={{
                              px: 1.5,
                              py: 0.5,
                              borderRadius: 1.25,
                              border: '1px solid',
                              borderColor: active
                                ? 'rgba(249,115,22,0.35)'
                                : 'transparent',
                              bgcolor: active
                                ? 'rgba(249,115,22,0.14)'
                                : 'transparent',
                              color: active ? '#fb923c' : '#a1a1aa',
                              fontFamily: 'Inter, sans-serif',
                              fontSize: '0.76rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              transition:
                                'background-color 120ms ease, color 120ms ease',
                              '&:hover': {
                                color: active ? '#fb923c' : '#fafafa',
                              },
                            }}
                          >
                            {tab.label}
                          </Box>
                        );
                      })}
                    </Box>

                    <BreakdownList
                      rows={fellowshipBreakdownRows}
                      total={overview.fellowships.total}
                    />
                  </Box>
                </Collapse>
              </Box>
            </Box>
          </Box>
        </Box>
      )}
    </FellowshipPageLayout>
  );
};

export default FellowshipOverviewAdmin;
