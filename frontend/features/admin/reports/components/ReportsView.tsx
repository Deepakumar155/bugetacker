'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { useToast } from '@/components/feedback/Toast/Toast';
import { api } from '@/lib/api';
import { ENDPOINTS } from '@/api/endpoints';
import { getErrorMessage } from '@/lib/api-error';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import {
  createReportConfig,
  deleteGeneratedReport,
  deleteReportConfig,
  downloadReportPdf,
  generateReportNow,
  getGeneratedReport,
  listGeneratedReports,
  listReportConfigs,
  updateReportConfig,
  type GeneratedReportDetail,
  type ReportConfigItem,
  type ReportConfigPayload,
} from '@/api/reports.api';
import ReportConfigModal from './ReportConfigModal';
import ReportSnapshotDialog from './ReportSnapshotDialog';

export default function ReportsView() {
  const toast = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReportConfigItem | null>(null);
  const [viewingReport, setViewingReport] = useState<GeneratedReportDetail | null>(null);

  const { data: configs = [], isLoading: loadingConfigs } = useQuery({
    queryKey: ['reports', 'configs'],
    queryFn: listReportConfigs,
  });

  const { data: generatedList = [], isLoading: loadingGenerated } = useQuery({
    queryKey: ['reports', 'generated'],
    queryFn: () => listGeneratedReports(50),
  });

  const { data: projectsData } = useProjects({ page: 1, limit: 100, search: '', status: 'all' });
  const projects = (projectsData?.items ?? []).map((p) => ({ id: p.id, name: p.name }));

  const { data: usersResp } = useQuery({
    queryKey: ['reports', 'users'],
    queryFn: () => api.get<{ items?: Array<{ id: string; first_name?: string | null; last_name?: string | null; email: string; is_active?: boolean }> }>(ENDPOINTS.users.list, { params: { limit: 100 } }),
  });

  const { data: rolesResp } = useQuery({
    queryKey: ['reports', 'roles'],
    queryFn: () => api.get<{ items?: Array<{ id: string; role_name: string; is_active?: boolean }> } | Array<{ id: string; role_name: string; is_active?: boolean }>>(ENDPOINTS.roles.list, { params: { limit: 100 } }),
  });

  const users = usersResp?.items ?? [];
  const roles = Array.isArray(rolesResp) ? rolesResp : (rolesResp?.items ?? []);

  const createMutation = useMutation({
    mutationFn: (payload: ReportConfigPayload) => createReportConfig(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'configs'] });
      toast.success('Report template created');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReportConfigPayload }) => updateReportConfig(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'configs'] });
      toast.success('Report template updated');
    },
  });

  const deleteConfigMutation = useMutation({
    mutationFn: (id: string) => deleteReportConfig(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'configs'] });
      qc.invalidateQueries({ queryKey: ['reports', 'generated'] });
      toast.success('Report template deleted');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const generateMutation = useMutation({
    mutationFn: (configId: string) => generateReportNow(configId),
    onSuccess: (detail) => {
      qc.invalidateQueries({ queryKey: ['reports', 'configs'] });
      qc.invalidateQueries({ queryKey: ['reports', 'generated'] });
      toast.success(`Generated "${detail.report_name}"`);
      setViewingReport(detail);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteGeneratedMutation = useMutation({
    mutationFn: (id: string) => deleteGeneratedReport(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'generated'] });
      toast.success('Generated report deleted');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleSaveConfig = async (payload: ReportConfigPayload, editingId?: string) => {
    if (editingId) {
      await updateMutation.mutateAsync({ id: editingId, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
  };

  const handleViewGenerated = async (id: string) => {
    try {
      const detail = await getGeneratedReport(id);
      setViewingReport(detail);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleExportPdf = async (id: string, name: string) => {
    try {
      await downloadReportPdf(id, name);
      toast.success(`Downloaded "${name}.pdf"`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <PageContainer>
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <PageHeader
          title="Configurable Reports"
          subtitle="Build multiple custom reports with selected sections, X vs Y comparisons, automatic schedules, and PDF export"
          action={
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}
            >
              New Report
            </Button>
          }
        />

        <Card sx={{ overflow: 'hidden' }}>
          <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', px: 2 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)}>
              <Tab label={`Report Templates (${configs.length})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
              <Tab label={`Generated Reports (${generatedList.length})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
            </Tabs>
          </Box>

          {tab === 0 && (
            <Box sx={{ p: 2 }}>
              {loadingConfigs ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                  <CircularProgress size={26} />
                </Box>
              ) : configs.length === 0 ? (
                <EmptyState
                  title="No report templates yet"
                  description="Create your first configurable report to choose sections, comparisons, schedule, and PDF delivery"
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Report Name</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Sections &amp; Comparisons</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Schedule</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Auto-Send To</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Last Generated</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }} align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {configs.map((cfg) => (
                        <TableRow key={cfg.id} hover>
                          <TableCell>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{cfg.name}</Typography>
                            {cfg.description && (
                              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{cfg.description}</Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                              {cfg.included_sections.map((s) => (
                                <Chip key={s} label={s.replace(/_/g, ' ')} size="small" variant="outlined" sx={{ fontSize: 10.5, height: 20 }} />
                              ))}
                              {cfg.comparisons.map((c) => (
                                <Chip key={c} label={c.replace(/_/g, ' ')} size="small" color="primary" variant="outlined" sx={{ fontSize: 10.5, height: 20 }} />
                              ))}
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={cfg.frequency === 'MANUAL' ? 'Manual Only' : `${cfg.frequency} • ${cfg.schedule_time}`}
                              color={cfg.is_active && cfg.frequency !== 'MANUAL' ? 'success' : 'default'}
                              variant="outlined"
                              sx={{ fontSize: 11, fontWeight: 600 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 12.5 }}>
                              {cfg.recipient_label || 'App Only'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                              {cfg.last_generated_at ? new Date(cfg.last_generated_at).toLocaleString() : 'Never'}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<PlayArrowOutlinedIcon />}
                                disabled={generateMutation.isPending}
                                onClick={() => generateMutation.mutate(cfg.id)}
                                sx={{ textTransform: 'none', fontSize: 12, fontWeight: 600 }}
                              >
                                Generate Now
                              </Button>
                              <Tooltip title="Edit">
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    setEditing(cfg);
                                    setModalOpen(true);
                                  }}
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Delete">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => deleteConfigMutation.mutate(cfg.id)}
                                >
                                  <DeleteOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}

          {tab === 1 && (
            <Box sx={{ p: 2 }}>
              {loadingGenerated ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                  <CircularProgress size={26} />
                </Box>
              ) : generatedList.length === 0 ? (
                <EmptyState
                  title="No generated reports yet"
                  description="Click Generate Now on any report template to create a snapshot and export PDF"
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Report Name</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Trigger</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Contents</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Generated At</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12 }} align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {generatedList.map((g) => (
                        <TableRow key={g.id} hover>
                          <TableCell sx={{ fontWeight: 700, fontSize: 13.5 }}>{g.report_name}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={g.trigger_type}
                              color={g.trigger_type === 'SCHEDULED' ? 'info' : 'default'}
                              variant="outlined"
                              sx={{ fontSize: 11 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                              {g.included_sections.length} section(s), {g.comparisons.length} comparison(s)
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                            {new Date(g.generated_at).toLocaleString()}
                          </TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<VisibilityOutlinedIcon />}
                                onClick={() => handleViewGenerated(g.id)}
                                sx={{ textTransform: 'none', fontSize: 12 }}
                              >
                                View
                              </Button>
                              <Button
                                size="small"
                                variant="contained"
                                startIcon={<PictureAsPdfOutlinedIcon />}
                                onClick={() => handleExportPdf(g.id, g.report_name)}
                                sx={{ textTransform: 'none', fontSize: 12 }}
                              >
                                Export PDF
                              </Button>
                              <Tooltip title="Delete">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => deleteGeneratedMutation.mutate(g.id)}
                                >
                                  <DeleteOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </Card>
      </Box>

      <ReportConfigModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        projects={projects}
        users={users}
        roles={roles}
        onSave={handleSaveConfig}
        saving={createMutation.isPending || updateMutation.isPending}
      />

      <ReportSnapshotDialog
        open={Boolean(viewingReport)}
        report={viewingReport}
        onClose={() => setViewingReport(null)}
      />
    </PageContainer>
  );
}
