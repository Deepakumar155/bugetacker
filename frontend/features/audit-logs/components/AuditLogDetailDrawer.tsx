'use client';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import type { AuditLogItem } from '../types/audit-logs.types';

interface AuditLogDetailDrawerProps {
  log: AuditLogItem | null;
  onClose: () => void;
}

function MetaRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 110 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          fontWeight: 500,
          textAlign: 'right',
          wordBreak: 'break-word',
          fontFamily: label === 'Request ID' || label === 'IP Address' ? 'monospace' : 'inherit',
        }}
      >
        {value ?? '-'}
      </Typography>
    </Box>
  );
}

export default function AuditLogDetailDrawer({ log, onClose }: AuditLogDetailDrawerProps) {
  return (
    <Drawer
      anchor="right"
      open={Boolean(log)}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 540 }, p: 3 } } }}
    >
      {log && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                {log.action}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {new Date(log.created_at).toLocaleString()}
              </Typography>
            </Box>
            <IconButton onClick={onClose} size="small" aria-label="Close details">
              <CloseIcon />
            </IconButton>
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Chip size="small" label={log.scope.toUpperCase()} color={log.scope === 'platform' ? 'primary' : 'default'} />
            <Chip size="small" label={log.category} variant="outlined" />
            <Chip
              size="small"
              label={log.severity}
              color={log.severity === 'critical' ? 'error' : log.severity === 'warning' ? 'warning' : 'info'}
            />
            <Chip
              size="small"
              label={log.status}
              color={log.status === 'failure' ? 'error' : 'success'}
              variant="outlined"
            />
          </Box>

          {log.summary && (
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 2 }}>
              <Typography variant="body2">{log.summary}</Typography>
            </Paper>
          )}

          <Divider />

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              Actor & Context
            </Typography>
            <MetaRow label="Actor" value={log.username} />
            <MetaRow label="Role" value={log.role} />
            <MetaRow label="Actor Type" value={log.actor_type} />
            {log.tenant_name && <MetaRow label="Tenant" value={log.tenant_name} />}
            <MetaRow label="Entity" value={log.entity_type ? `${log.entity_type}: ${log.entity_name ?? log.entity_id ?? ''}` : null} />
            <MetaRow label="IP Address" value={log.ip_address} />
            <MetaRow label="Endpoint" value={log.method && log.endpoint ? `${log.method} ${log.endpoint}` : log.endpoint} />
            <MetaRow label="Status Code" value={log.status_code} />
            <MetaRow label="Request ID" value={log.request_id} />
            <MetaRow label="User Agent" value={log.user_agent} />
          </Box>

          {(log.old_values || log.new_values) && (
            <>
              <Divider />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Changes (Before vs. After)
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.5,
                  }}
                >
                  <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, overflow: 'auto' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                      BEFORE
                    </Typography>
                    <Box component="pre" sx={{ m: 0, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {log.old_values ? JSON.stringify(log.old_values, null, 2) : '—'}
                    </Box>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, overflow: 'auto' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                      AFTER
                    </Typography>
                    <Box component="pre" sx={{ m: 0, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {log.new_values ? JSON.stringify(log.new_values, null, 2) : '—'}
                    </Box>
                  </Paper>
                </Box>
              </Box>
            </>
          )}
        </Box>
      )}
    </Drawer>
  );
}
