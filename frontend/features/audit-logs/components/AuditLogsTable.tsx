'use client';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { AuditLogItem, AuditLogMode } from '../types/audit-logs.types';

interface AuditLogsTableProps {
  mode: AuditLogMode;
  items: AuditLogItem[];
  loading: boolean;
  onSelect: (log: AuditLogItem) => void;
}

function severityColor(sev: string): 'error' | 'warning' | 'info' {
  if (sev === 'critical') return 'error';
  if (sev === 'warning') return 'warning';
  return 'info';
}

export default function AuditLogsTable({
  mode,
  items,
  loading,
  onSelect,
}: AuditLogsTableProps) {
  const isPlatform = mode === 'platform';
  const gridTemplate = isPlatform
    ? '150px 180px 130px 1fr 140px 110px 115px'
    : '150px 190px 1fr 150px 110px 115px';

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2.5, overflowX: 'auto' }}>
      <Box sx={{ minWidth: isPlatform ? 980 : 840 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: gridTemplate,
            gap: 1.5,
            px: 2,
            py: 1.25,
            bgcolor: 'action.hover',
            borderBottom: 1,
            borderColor: 'divider',
            fontSize: 12,
            fontWeight: 700,
            color: 'text.secondary',
            textTransform: 'uppercase',
          }}
        >
          <span>Timestamp</span>
          <span>Actor</span>
          {isPlatform && <span>Scope / Tenant</span>}
          <span>Event &amp; Summary</span>
          <span>Target</span>
          <span>Severity / Status</span>
          <span>IP Address</span>
        </Box>

        {loading && items.length === 0 ? (
          <Box sx={{ p: 2, display: 'grid', gap: 1.5 }}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} variant="rounded" height={44} />
            ))}
          </Box>
        ) : items.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              No audit log entries match the selected filters.
            </Typography>
          </Box>
        ) : (
          items.map((log) => (
            <Box
              key={log.id}
              onClick={() => onSelect(log)}
              sx={{
                display: 'grid',
                gridTemplateColumns: gridTemplate,
                gap: 1.5,
                px: 2,
                py: 1.5,
                alignItems: 'center',
                borderBottom: 1,
                borderColor: 'divider',
                cursor: 'pointer',
                '&:last-child': { borderBottom: 0 },
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Typography variant="caption" color="text.secondary">
                {new Date(log.created_at).toLocaleString()}
              </Typography>

              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {log.username ?? 'System'}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                  {log.role ?? log.actor_type}
                </Typography>
              </Box>

              {isPlatform && (
                <Box sx={{ minWidth: 0 }}>
                  <Chip
                    size="small"
                    label={log.scope}
                    color={log.scope === 'platform' ? 'primary' : 'default'}
                    sx={{ height: 20, fontSize: 11, textTransform: 'capitalize' }}
                  />
                  {log.tenant_name && (
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.25 }}>
                      {log.tenant_name}
                    </Typography>
                  )}
                </Box>
              )}

              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {log.action}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                  {log.summary ?? log.category}
                </Typography>
              </Box>

              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }} noWrap>
                  {log.entity_type ?? '-'}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                  {log.entity_name ?? log.entity_id ?? ''}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                <Chip
                  size="small"
                  label={log.severity}
                  color={severityColor(log.severity)}
                  sx={{ height: 20, fontSize: 11 }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 600,
                    color: log.status === 'failure' ? 'error.main' : 'success.main',
                  }}
                >
                  {log.status}
                </Typography>
              </Box>

              <Typography variant="caption" sx={{ fontFamily: 'monospace' }} noWrap>
                {log.ip_address ?? '-'}
              </Typography>
            </Box>
          ))
        )}
      </Box>
    </Paper>
  );
}
