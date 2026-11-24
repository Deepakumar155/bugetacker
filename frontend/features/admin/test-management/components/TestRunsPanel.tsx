'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import AddIcon from '@mui/icons-material/Add';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { getInitials } from '@/lib/utils';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useTestRuns } from '../hooks/useTestRuns';
import type { TestRun } from '../types/test-management.types';
import CreateTestRunModal from './CreateTestRunModal';
import ExecutionConsole from './ExecutionConsole';

interface Props {
  projectId?: string;
}

export default function TestRunsPanel({ projectId }: Props) {
  const { canAny } = useTenantPermissions();
  const canCreateRun = canAny(PERMISSIONS.testRunsCreate);
  const canExecuteRun = canAny(PERMISSIONS.testRunsExecute);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);

  const { data, isLoading } = useTestRuns(projectId ? { project_id: projectId } : undefined);
  const runs = (data?.items ?? []) as TestRun[];

  if (selectedRun) {
    return <ExecutionConsole testRun={selectedRun} onBack={() => setSelectedRun(null)} />;
  }

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 18 }}>Test Runs</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Execute test cycles, log results, and track pass/fail metrics
          </Typography>
        </Box>
        {canCreateRun && (
          <Button
            startIcon={<AddIcon />}
            onClick={() => setCreateOpen(true)}
            sx={{ py: 0.75, px: 2, fontSize: 13 }}
          >
            New Run
          </Button>
        )}
      </Box>

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 720 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Run Name
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 130 }}>
                  Environment
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 165 }}>
                  Run By (Runner)
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 145 }}>
                  Created By
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 170 }}>
                  Status &amp; Results
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Created
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Action
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {runs.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      title="No test runs found"
                      description="Create a test run to start executing test cases"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                runs.map((run) => {
                  const statusLabel = run.status || 'Planned';
                  const statusColor = run.status_color || '#6366f1';
                  const summary = run.summary;
                  return (
                    <TableRow
                      key={run.id}
                      hover
                      onClick={() => setSelectedRun(run)}
                      sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                    >
                      <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {run.run_key && (
                            <Chip
                              label={run.run_key}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: 10.5, fontWeight: 700 }}
                            />
                          )}
                          <Typography sx={{ fontWeight: 500, fontSize: 14 }}>{run.name}</Typography>
                        </Box>
                        {run.description && (
                          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                            {run.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Chip label={run.environment || 'Staging'} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Avatar sx={{ width: 24, height: 24, fontSize: 11, bgcolor: run.assigned_to_name ? 'secondary.main' : 'primary.main' }}>
                            {getInitials(run.assigned_to_name || run.created_by_name || 'Admin')}
                          </Avatar>
                          <Box>
                            <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>
                              {run.assigned_to_name || run.created_by_name || 'Admin'}
                            </Typography>
                            <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                              {run.assigned_to_name ? 'Assigned Runner' : 'Runner'}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <Avatar sx={{ width: 22, height: 22, fontSize: 10, bgcolor: 'primary.main' }}>
                            {getInitials(run.created_by_name || 'Admin')}
                          </Avatar>
                          <Typography sx={{ fontSize: 12.5 }}>
                            {run.created_by_name || 'Admin'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                          <Chip
                            label={statusLabel}
                            size="small"
                            sx={{
                              fontSize: 11,
                              height: 22,
                              fontWeight: 600,
                              bgcolor: `${statusColor}22`,
                              color: statusColor,
                              border: `1px solid ${statusColor}55`,
                            }}
                          />
                          {summary && summary.total > 0 && (
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              <Chip label={`${summary.passed}P`} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: '#22c55e22', color: '#22c55e' }} />
                              <Chip label={`${summary.failed}F`} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: '#ef444422', color: '#ef4444' }} />
                              <Chip label={`${summary.total} Total`} size="small" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                            </Box>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                        {run.created_at ? new Date(run.created_at).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Button
                          size="small"
                          startIcon={<PlayArrowIcon />}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRun(run);
                          }}
                          sx={{ py: 0.5, px: 1.5, fontSize: 12 }}
                        >
                          {canExecuteRun ? 'Execute' : 'View'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {canCreateRun && (
        <CreateTestRunModal projectId={projectId} open={createOpen} onClose={() => setCreateOpen(false)} />
      )}
    </Box>
  );
}
