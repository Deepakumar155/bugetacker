'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import SendIcon from '@mui/icons-material/Send';
import Modal from '@/components/ui/Modal/Modal';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import {
  useTimesheetDetail,
  useSubmitTimesheet,
  useApproveTimesheet,
} from '../hooks/useTimeLogs';
import RejectTimesheetModal from './RejectTimesheetModal';

interface Props {
  open: boolean;
  onClose: () => void;
  timesheetId: string | null;
  onRefresh?: () => void;
}

const STATUS_COLOR_MAP: Record<string, 'default' | 'primary' | 'warning' | 'success' | 'error'> = {
  DRAFT: 'default',
  SUBMITTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

export default function TimesheetDetailModal({ open, onClose, timesheetId, onRefresh }: Props) {
  const toast = useToast();
  const { user, isAdmin, canAny } = useTenantPermissions();
  const canWriteTimesheets = canAny(PERMISSIONS.timesheetsWrite);
  const canApproveTimesheets = canAny(PERMISSIONS.timesheetsApprove);
  const canManageTimesheets = canAny(PERMISSIONS.timesheetsManage);
  const { data: timesheet, isLoading, refetch } = useTimesheetDetail(timesheetId);
  const submitMutation = useSubmitTimesheet();
  const approveMutation = useApproveTimesheet();

  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionError, setActionError] = useState('');

  const handleSubmit = async () => {
    if (!timesheetId) return;
    setActionError('');
    try {
      await submitMutation.mutateAsync({ id: timesheetId });
      toast.success('Timesheet submitted for approval!');
      refetch();
      onRefresh?.();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  };

  const handleApprove = async () => {
    if (!timesheetId) return;
    setActionError('');
    try {
      await approveMutation.mutateAsync(timesheetId);
      toast.success('Timesheet approved successfully!');
      refetch();
      onRefresh?.();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={timesheet ? `Timesheet: ${timesheet.period_start} → ${timesheet.period_end}` : 'Timesheet Details'}
        subtitle={timesheet?.user_name ? `Submitted by ${timesheet.user_name} (${timesheet.user_email})` : ''}
        width={800}
      >
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress size={36} />
          </Box>
        ) : !timesheet ? (
          <Typography color="text.secondary">Timesheet not found.</Typography>
        ) : (
          <Box sx={{ pt: 1 }}>
            {actionError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {actionError}
              </Alert>
            )}

            {timesheet.status === 'REJECTED' && timesheet.rejection_reason && (
              <Alert severity="error" sx={{ mb: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Rejection Reason:
                </Typography>
                <Typography variant="body2">{timesheet.rejection_reason}</Typography>
              </Alert>
            )}

            {/* Status & Summary Cards */}
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { sm: 'center' },
                justifyContent: 'space-between',
                gap: 2,
                p: 2,
                mb: 2.5,
                bgcolor: 'action.hover',
                borderRadius: 1.5,
              }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Current Status
                </Typography>
                <Chip
                  label={timesheet.status}
                  color={STATUS_COLOR_MAP[timesheet.status] || 'default'}
                  size="small"
                  sx={{ mt: 0.5, fontWeight: 600 }}
                />
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Total Hours
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: 'primary.main' }}>
                  {Number(timesheet.total_hours).toFixed(1)} hrs
                </Typography>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Entries Count
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 600 }}>
                  {timesheet.entries_count ?? timesheet.time_logs?.length ?? 0}
                </Typography>
              </Box>

              {timesheet.approved_by_name && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Approved By
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'success.main' }}>
                    {timesheet.approved_by_name}
                  </Typography>
                </Box>
              )}
            </Box>

            {timesheet.notes && (
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  Submitter Notes:
                </Typography>
                <Typography variant="body2" sx={{ bgcolor: 'background.paper', p: 1.5, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                  {timesheet.notes}
                </Typography>
              </Box>
            )}

            {/* Linked Time Logs Table */}
            <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
              Linked Work Logs ({timesheet.time_logs?.length ?? 0})
            </Typography>
            <TableContainer component={Paper} variant="outlined" sx={{ mb: 3, maxHeight: 320 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Issue / Task</TableCell>
                    <TableCell>Activity</TableCell>
                    <TableCell align="right">Hours</TableCell>
                    <TableCell>Description</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {timesheet.time_logs && timesheet.time_logs.length > 0 ? (
                    timesheet.time_logs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{log.spent_date}</TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {log.issue_key || '—'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 160, display: 'block' }}>
                            {log.issue_title}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip label={log.activity_type} size="small" variant="outlined" />
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {Number(log.hours).toFixed(1)}h
                        </TableCell>
                        <TableCell sx={{ maxWidth: 220, fontSize: '0.8125rem' }}>
                          {log.description || '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                        No time logs linked to this timesheet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <Divider sx={{ my: 2 }} />

            {/* Actions Bar */}
            <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', alignItems: 'center' }}>
              <Button variant="outlined" color="inherit" onClick={onClose}>
                Close
              </Button>

              {(timesheet.status === 'DRAFT' || timesheet.status === 'REJECTED') &&
                canWriteTimesheets &&
                (isAdmin || canManageTimesheets || timesheet.user_id === user?.id) && (
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<SendIcon />}
                    onClick={handleSubmit}
                    disabled={submitMutation.isPending}
                  >
                    {submitMutation.isPending ? 'Submitting...' : 'Submit for Approval'}
                  </Button>
                )}

              {timesheet.status === 'SUBMITTED' &&
                canApproveTimesheets &&
                (isAdmin || timesheet.user_id !== user?.id) && (
                  <>
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<HighlightOffIcon />}
                      onClick={() => setRejectOpen(true)}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<CheckCircleIcon />}
                      onClick={handleApprove}
                      disabled={approveMutation.isPending}
                    >
                      {approveMutation.isPending ? 'Approving...' : 'Approve Timesheet'}
                    </Button>
                  </>
                )}
            </Box>
          </Box>
        )}
      </Modal>

      {canApproveTimesheets && (
        <RejectTimesheetModal
          open={rejectOpen}
          onClose={() => setRejectOpen(false)}
          timesheetId={timesheetId}
          onSuccess={() => {
            refetch();
            onRefresh?.();
          }}
        />
      )}
    </>
  );
}
