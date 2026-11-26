'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import type { DashboardTrendBucket } from '../types/dashboard.types';

interface IssueVelocityChartCardProps {
  trend: DashboardTrendBucket[];
  days: number;
  loading: boolean;
}

export default function IssueVelocityChartCard({ trend, days, loading }: IssueVelocityChartCardProps) {
  const theme = useTheme();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 220;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 32;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    2,
    ...trend.map((b) => Math.max(b.created, b.closed)),
  );
  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];

  const getX = (idx: number) =>
    trend.length <= 1 ? padL + plotW / 2 : padL + (idx / (trend.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const createdPoints = trend.map((b, i) => `${getX(i)},${getY(b.created)}`).join(' ');
  const closedPoints = trend.map((b, i) => `${getX(i)},${getY(b.closed)}`).join(' ');

  const createdArea =
    trend.length > 0
      ? `M ${getX(0)},${padT + plotH} L ${createdPoints.replaceAll(' ', ' L ')} L ${getX(trend.length - 1)},${padT + plotH} Z`
      : '';
  const closedArea =
    trend.length > 0
      ? `M ${getX(0)},${padT + plotH} L ${closedPoints.replaceAll(' ', ' L ')} L ${getX(trend.length - 1)},${padT + plotH} Z`
      : '';

  const totalCreated = trend.reduce((acc, b) => acc + b.created, 0);
  const totalClosed = trend.reduce((acc, b) => acc + b.closed, 0);

  return (
    <Card sx={{ p: 3.5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 2.5, flexWrap: 'wrap' }}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Issue Velocity Trend</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.35 }}>
            Created vs. resolved issues over the last {days} days
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#0EA5E9' }} />
            <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
              Created ({totalCreated})
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#10B981' }} />
            <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
              Resolved ({totalClosed})
            </Typography>
          </Box>
        </Box>
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={220} sx={{ borderRadius: '12px' }} />
      ) : trend.length === 0 || (totalCreated === 0 && totalClosed === 0) ? (
        <Box sx={{ height: 210, display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
          <Typography sx={{ fontSize: 14 }}>
            No issue activity recorded in the last {days} days.
          </Typography>
        </Box>
      ) : (
        <Box sx={{ position: 'relative', width: '100%' }}>
          <Box
            component="svg"
            viewBox={`0 0 ${width} ${height}`}
            sx={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          >
            <defs>
              <linearGradient id="dashCreatedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="dashClosedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke={theme.palette.divider}
                    strokeDasharray="4 4"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill={theme.palette.text.secondary}
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {createdArea && <path d={createdArea} fill="url(#dashCreatedGrad)" />}
            {closedArea && <path d={closedArea} fill="url(#dashClosedGrad)" />}

            <polyline
              fill="none"
              stroke="#0EA5E9"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={createdPoints}
            />
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={closedPoints}
            />

            {trend.map((b, i) => {
              const cx = getX(i);
              const cyCreated = getY(b.created);
              const cyClosed = getY(b.closed);
              const isHover = hoveredIdx === i;
              return (
                <g
                  key={`${b.label}-${i}`}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={cx - 18}
                    y={padT}
                    width={36}
                    height={plotH + padB}
                    fill="transparent"
                  />
                  {isHover && (
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padT}
                      y2={padT + plotH}
                      stroke={theme.palette.text.secondary}
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cyCreated}
                    r={isHover ? 5.5 : 3.5}
                    fill="#0EA5E9"
                    stroke={theme.palette.background.paper}
                    strokeWidth={2}
                  />
                  <circle
                    cx={cx}
                    cy={cyClosed}
                    r={isHover ? 5.5 : 3.5}
                    fill="#10B981"
                    stroke={theme.palette.background.paper}
                    strokeWidth={2}
                  />
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={isHover ? 700 : 500}
                    fill={isHover ? theme.palette.text.primary : theme.palette.text.secondary}
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}
          </Box>

          {hoveredIdx !== null && trend[hoveredIdx] && (
            <Box
              sx={{
                position: 'absolute',
                top: 4,
                right: 8,
                px: 1.5,
                py: 0.75,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
                fontSize: 12,
                fontWeight: 600,
                pointerEvents: 'none',
              }}
            >
              {trend[hoveredIdx].label}: {trend[hoveredIdx].created} created · {trend[hoveredIdx].closed} resolved
            </Box>
          )}
        </Box>
      )}
    </Card>
  );
}
