'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import Card from '@/components/ui/Card/Card';
import { useToast } from '@/components/feedback/Toast/Toast';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';

interface SlaSettingsResponse {
  reopen_grace_period_days: number;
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

  const [graceDays, setGraceDays] = useState<string>('7');

  useEffect(() => {
    if (data && typeof data.reopen_grace_period_days === 'number') {
      setGraceDays(String(data.reopen_grace_period_days));
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (days: number) =>
      api.put<SlaSettingsResponse>('/tenants/sla-settings', { reopen_grace_period_days: days }),
    onSuccess: (res) => {
      queryClient.setQueryData(['tenant', 'sla-settings'], res);
      toast.success('Reopen SLA policy saved');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(graceDays);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 365) {
      toast.error('Grace period must be a whole number between 0 and 365 days');
      return;
    }
    saveMutation.mutate(parsed);
  };

  return (
    <Card sx={{ p: 3, maxWidth: 640 }}>
      <Typography sx={{ fontSize: 17, fontWeight: 700, mb: 0.5 }}>
        Bug &amp; Issue Reopen SLA Policy
      </Typography>
      <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mb: 2.5 }}>
        Control how many days after a bug or issue is closed it can still be reopened before requiring a new defect report.
      </Typography>

      {isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to load SLA policy settings.
        </Alert>
      )}

      <Box component="form" onSubmit={handleSave} sx={{ display: 'grid', gap: 2 }}>
        <TextField
          label="Reopen Grace Period (Days)"
          type="number"
          size="small"
          fullWidth
          disabled={isLoading || !canManage}
          slotProps={{ htmlInput: { min: 0, max: 365, step: 1 } }}
          value={graceDays}
          onChange={(e) => setGraceDays(e.target.value)}
          helperText="Set to 0 to disallow reopening closed bugs/issues immediately, or 7 (default) to allow reopening within 7 days of closure."
        />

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
