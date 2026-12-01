'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import Card from '@/components/ui/Card/Card';
import { useToast } from '@/components/feedback/Toast/Toast';
import { api } from '@/lib/api';
import { ENDPOINTS } from '@/api/endpoints';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';

export interface BugPrioritySlaRule {
  priority_id: string;
  priority_code?: string | null;
  priority_name: string;
  priority_color?: string | null;
  resolution_hours: number;
  warning_threshold_pct: number;
  escalation_enabled: boolean;
  escalate_to_type: 'NONE' | 'USER' | 'ROLE';
  escalate_to_user_id?: string | null;
  escalate_to_user_name?: string | null;
  escalate_to_role_id?: string | null;
  escalate_to_role_name?: string | null;
}

interface SlaSettingsResponse {
  reopen_grace_period_days: number;
  bug_priority_slas: BugPrioritySlaRule[];
}

interface TenantUserOption {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email: string;
  is_active?: boolean;
}

interface TenantRoleOption {
  id: string;
  role_name: string;
  is_active?: boolean;
}

interface CheckEscalationResponse {
  checked_count: number;
  breached_count: number;
  escalated_count: number;
}

export default function SlaSettingsTab() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.workflowsManage);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['tenant', 'sla-settings'],
    queryFn: () => api.get<SlaSettingsResponse>('/tenants/sla-settings'),
  });

  const { data: usersResp } = useQuery({
    queryKey: ['tenant', 'sla-users'],
    queryFn: () => api.get<{ items?: TenantUserOption[] } | TenantUserOption[]>(ENDPOINTS.users.list, { params: { limit: 100 } }),
    enabled: canManage,
  });

  const { data: rolesResp } = useQuery({
    queryKey: ['tenant', 'sla-roles'],
    queryFn: () => api.get<{ items?: TenantRoleOption[] } | TenantRoleOption[]>(ENDPOINTS.roles.list, { params: { limit: 100 } }),
    enabled: canManage,
  });

  const usersList: TenantUserOption[] = Array.isArray(usersResp)
    ? usersResp
    : (usersResp?.items ?? []);
  const rolesList: TenantRoleOption[] = Array.isArray(rolesResp)
    ? rolesResp
    : (rolesResp?.items ?? []);

  const [graceDays, setGraceDays] = useState<string>('7');
  const [rules, setRules] = useState<BugPrioritySlaRule[]>([]);

  useEffect(() => {
    if (!data) return;
    if (typeof data.reopen_grace_period_days === 'number') {
      setGraceDays(String(data.reopen_grace_period_days));
    }
    if (Array.isArray(data.bug_priority_slas)) {
      setRules(data.bug_priority_slas);
    }
  }, [data]);

  const updateRule = (priorityId: string, patch: Partial<BugPrioritySlaRule>) => {
    setRules((prev) =>
      prev.map((r) => (r.priority_id === priorityId ? { ...r, ...patch } : r)),
    );
  };

  const saveMutation = useMutation({
    mutationFn: (payload: {
      reopen_grace_period_days: number;
      bug_priority_slas: Array<{
        priority_id: string;
        resolution_hours: number;
        warning_threshold_pct: number;
        escalation_enabled: boolean;
        escalate_to_type: string;
        escalate_to_user_id: string | null;
        escalate_to_role_id: string | null;
      }>;
    }) => api.put<SlaSettingsResponse>('/tenants/sla-settings', payload),
    onSuccess: (res) => {
      queryClient.setQueryData(['tenant', 'sla-settings'], res);
      toast.success('SLA policy and priority escalation rules saved');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const checkEscalationsMutation = useMutation({
    mutationFn: () => api.post<CheckEscalationResponse>('/tenants/sla-escalations/check', {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      toast.success(
        `Checked ${res.checked_count} open bug(s): ${res.breached_count} breached, ${res.escalated_count} escalated`,
      );
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDays = Number(graceDays);
    if (!Number.isInteger(parsedDays) || parsedDays < 0 || parsedDays > 365) {
      toast.error('Grace period must be a whole number between 0 and 365 days');
      return;
    }

    for (const r of rules) {
      if (!Number.isFinite(r.resolution_hours) || r.resolution_hours <= 0 || r.resolution_hours > 720) {
        toast.error(`${r.priority_name}: SLA hours must be between 1 and 720`);
        return;
      }
      if (!Number.isInteger(r.warning_threshold_pct) || r.warning_threshold_pct < 50 || r.warning_threshold_pct > 99) {
        toast.error(`${r.priority_name}: Warning % must be between 50 and 99`);
        return;
      }
      if (r.escalation_enabled && r.escalate_to_type === 'USER' && !r.escalate_to_user_id) {
        toast.error(`${r.priority_name}: Please select a person to report SLA breaches to`);
        return;
      }
      if (r.escalation_enabled && r.escalate_to_type === 'ROLE' && !r.escalate_to_role_id) {
        toast.error(`${r.priority_name}: Please select a role to report SLA breaches to`);
        return;
      }
    }

    saveMutation.mutate({
      reopen_grace_period_days: parsedDays,
      bug_priority_slas: rules.map((r) => ({
        priority_id: r.priority_id,
        resolution_hours: Number(r.resolution_hours),
        warning_threshold_pct: Number(r.warning_threshold_pct),
        escalation_enabled: Boolean(r.escalation_enabled && r.escalate_to_type !== 'NONE'),
        escalate_to_type: r.escalate_to_type,
        escalate_to_user_id: r.escalate_to_type === 'USER' ? (r.escalate_to_user_id || null) : null,
        escalate_to_role_id: r.escalate_to_type === 'ROLE' ? (r.escalate_to_role_id || null) : null,
      })),
    });
  };

  return (
    <Card sx={{ p: 3, maxWidth: 1040 }}>
      <Box component="form" onSubmit={handleSave} sx={{ display: 'grid', gap: 3 }}>
        <Box>
          <Typography sx={{ fontSize: 17, fontWeight: 700, mb: 0.5 }}>
            Bug &amp; Issue Reopen SLA Policy
          </Typography>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mb: 2 }}>
            Control how many days after a bug or issue is closed it can still be reopened before requiring a new defect report.
          </Typography>

          {isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              Failed to load SLA policy settings.
            </Alert>
          )}

          <TextField
            label="Reopen Grace Period (Days)"
            type="number"
            size="small"
            sx={{ maxWidth: 360 }}
            disabled={isLoading || !canManage}
            slotProps={{ htmlInput: { min: 0, max: 365, step: 1 } }}
            value={graceDays}
            onChange={(e) => setGraceDays(e.target.value)}
            helperText="Set to 0 to disallow reopening immediately, or 7 (default) to allow reopening within 7 days."
          />
        </Box>

        <Divider />

        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', mb: 2 }}>
            <Box>
              <Typography sx={{ fontSize: 17, fontWeight: 700, mb: 0.5 }}>
                Priority-Based Bug SLA &amp; Escalation Reporting
              </Typography>
              <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
                Allocate target resolution hours per bug priority and choose the person or role to notify automatically when a bug breaches its SLA.
              </Typography>
            </Box>
            {canManage && (
              <Button
                type="button"
                variant="outlined"
                size="small"
                startIcon={<NotificationsActiveOutlinedIcon />}
                disabled={checkEscalationsMutation.isPending || isLoading}
                onClick={() => checkEscalationsMutation.mutate()}
                sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}
              >
                {checkEscalationsMutation.isPending ? 'Checking...' : 'Check & Escalate Now'}
              </Button>
            )}
          </Box>

          <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Priority</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, width: 120 }}>SLA Hours</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, width: 120 }}>Warn At (%)</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, width: 90 }}>Escalate</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, width: 145 }}>Report To</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, minWidth: 220 }}>Person / Role</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rules.map((rule) => (
                  <TableRow key={rule.priority_id}>
                    <TableCell>
                      <Chip
                        label={rule.priority_name}
                        size="small"
                        sx={{
                          fontWeight: 600,
                          fontSize: 12,
                          bgcolor: rule.priority_color ? `${rule.priority_color}22` : undefined,
                          color: rule.priority_color || undefined,
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        disabled={isLoading || !canManage}
                        slotProps={{ htmlInput: { min: 0.5, max: 720, step: 0.5, 'aria-label': `${rule.priority_name} SLA Hours` } }}
                        value={rule.resolution_hours}
                        onChange={(e) =>
                          updateRule(rule.priority_id, { resolution_hours: Number(e.target.value) })
                        }
                        sx={{ width: 95 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        disabled={isLoading || !canManage}
                        slotProps={{ htmlInput: { min: 50, max: 99, step: 5, 'aria-label': `${rule.priority_name} Warning Percent` } }}
                        value={rule.warning_threshold_pct}
                        onChange={(e) =>
                          updateRule(rule.priority_id, { warning_threshold_pct: Number(e.target.value) })
                        }
                        sx={{ width: 90 }}
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        size="small"
                        disabled={isLoading || !canManage}
                        checked={rule.escalation_enabled && rule.escalate_to_type !== 'NONE'}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateRule(rule.priority_id, {
                            escalation_enabled: checked,
                            escalate_to_type: checked && rule.escalate_to_type === 'NONE' ? 'USER' : rule.escalate_to_type,
                          });
                        }}
                        slotProps={{ input: { 'aria-label': `${rule.priority_name} Enable Escalation` } }}
                      />
                    </TableCell>
                    <TableCell>
                      <Select
                        size="small"
                        fullWidth
                        disabled={isLoading || !canManage}
                        value={rule.escalate_to_type}
                        onChange={(e) => {
                          const nextType = e.target.value as 'NONE' | 'USER' | 'ROLE';
                          updateRule(rule.priority_id, {
                            escalate_to_type: nextType,
                            escalation_enabled: nextType !== 'NONE',
                          });
                        }}
                      >
                        <MenuItem value="NONE">None</MenuItem>
                        <MenuItem value="USER">Person</MenuItem>
                        <MenuItem value="ROLE">Role</MenuItem>
                      </Select>
                    </TableCell>
                    <TableCell>
                      {rule.escalate_to_type === 'USER' ? (
                        <Select
                          size="small"
                          fullWidth
                          displayEmpty
                          disabled={isLoading || !canManage}
                          value={rule.escalate_to_user_id || ''}
                          onChange={(e) =>
                            updateRule(rule.priority_id, {
                              escalate_to_user_id: e.target.value || null,
                              escalation_enabled: true,
                            })
                          }
                        >
                          <MenuItem value="">Select person...</MenuItem>
                          {usersList
                            .filter((u) => u.is_active !== false)
                            .map((u) => {
                              const label = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
                              return (
                                <MenuItem key={u.id} value={u.id}>
                                  {label} ({u.email})
                                </MenuItem>
                              );
                            })}
                        </Select>
                      ) : rule.escalate_to_type === 'ROLE' ? (
                        <Select
                          size="small"
                          fullWidth
                          displayEmpty
                          disabled={isLoading || !canManage}
                          value={rule.escalate_to_role_id || ''}
                          onChange={(e) =>
                            updateRule(rule.priority_id, {
                              escalate_to_role_id: e.target.value || null,
                              escalation_enabled: true,
                            })
                          }
                        >
                          <MenuItem value="">Select role...</MenuItem>
                          {rolesList
                            .filter((r) => r.is_active !== false)
                            .map((r) => (
                              <MenuItem key={r.id} value={r.id}>
                                {r.role_name}
                              </MenuItem>
                            ))}
                        </Select>
                      ) : (
                        <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>
                          No escalation target
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        {canManage && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              type="submit"
              variant="contained"
              startIcon={<SaveOutlinedIcon />}
              disabled={saveMutation.isPending || isLoading}
              sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}
            >
              {saveMutation.isPending ? 'Saving...' : 'Save SLA Policy'}
            </Button>
          </Box>
        )}
      </Box>
    </Card>
  );
}
