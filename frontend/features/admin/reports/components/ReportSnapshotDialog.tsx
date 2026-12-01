'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { downloadReportPdf, type GeneratedReportDetail } from '@/api/reports.api';

interface Props {
  open: boolean;
  report: GeneratedReportDetail | null;
  onClose: () => void;
}

export default function ReportSnapshotDialog({ open, report, onClose }: Props) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  if (!report) return null;
  const snap = report.snapshot_data;
  const sections = Object.entries(snap?.sections || {});
  const comparisons = snap?.comparisons || [];
  const prevPeriod = snap?.previous_period || null;
  const projVs = snap?.project_vs_project || null;

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await downloadReportPdf(report.id, report.report_name);
      toast.success('PDF downloaded');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>{snap?.report_name || report.report_name}</Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {snap?.tenant_name} • {snap?.date_range_label} • Generated {new Date(report.generated_at).toLocaleString()}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button
            variant="contained"
            size="small"
            startIcon={<PictureAsPdfOutlinedIcon />}
            disabled={exporting}
            onClick={handleExportPdf}
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
          >
            {exporting ? 'Exporting...' : 'Export PDF'}
          </Button>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'grid', gap: 2.5 }}>
        {/* Included Sections */}
        {sections.length > 0 && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 1.75 }}>
            {sections.map(([key, sec]) => {
              const title = String(sec.title || key);
              const entries = Object.entries(sec).filter(([k]) => k !== 'title');
              return (
                <Box
                  key={key}
                  sx={{
                    p: 2,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    display: 'grid',
                    gap: 1,
                  }}
                >
                  <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{title}</Typography>
                  {entries.map(([mk, mv]) => {
                    if (mv && typeof mv === 'object' && !Array.isArray(mv)) {
                      const subEntries = Object.entries(mv as Record<string, unknown>);
                      return (
                        <Box key={mk} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, pt: 0.5 }}>
                          {subEntries.map(([sk, sv]) => (
                            <Chip key={sk} label={`${sk}: ${String(sv)}`} size="small" variant="outlined" sx={{ fontSize: 11 }} />
                          ))}
                        </Box>
                      );
                    }
                    return (
                      <Box key={mk} sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                          {mk.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </Typography>
                        <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{String(mv ?? 0)}</Typography>
                      </Box>
                    );
                  })}
                </Box>
              );
            })}
          </Box>
        )}

        {/* X vs Y Comparisons */}
        {comparisons.length > 0 && (
          <>
            <Divider />
            <Box>
              <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 1.5 }}>
                &ldquo;X vs Y&rdquo; Comparisons
              </Typography>
              <Box sx={{ display: 'grid', gap: 1.5 }}>
                {comparisons.map((c) => {
                  const total = Math.max(c.left_value + c.right_value, 1);
                  const leftPct = Math.round((c.left_value / total) * 100);
                  const rightPct = 100 - leftPct;
                  return (
                    <Box
                      key={c.key}
                      sx={{ p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', display: 'grid', gap: 1 }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{c.title}</Typography>
                        <Box sx={{ display: 'flex', gap: 1.5, fontSize: 12.5 }}>
                          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'primary.main' }}>
                            {c.left_label}: {c.left_value}{c.unit} ({leftPct}%)
                          </Typography>
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>vs</Typography>
                          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'secondary.main' }}>
                            {c.right_label}: {c.right_value}{c.unit} ({rightPct}%)
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', bgcolor: 'action.hover' }}>
                        <Box sx={{ width: `${leftPct}%`, bgcolor: 'primary.main' }} />
                        <Box sx={{ width: `${rightPct}%`, bgcolor: 'secondary.main' }} />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </>
        )}

        {/* Current vs Previous Period */}
        {prevPeriod && prevPeriod.length > 0 && (
          <>
            <Divider />
            <Box>
              <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 1 }}>
                Current Period vs Previous Period
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Metric</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Current</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Previous</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Delta</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {prevPeriod.map((row) => {
                    const diff = Number((row.current - row.previous).toFixed(2));
                    return (
                      <TableRow key={row.metric}>
                        <TableCell>{row.metric}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{row.current}</TableCell>
                        <TableCell>{row.previous}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={diff > 0 ? `+${diff}` : String(diff)}
                            color={diff > 0 ? 'primary' : diff < 0 ? 'success' : 'default'}
                            variant="outlined"
                            sx={{ height: 20, fontSize: 11, fontWeight: 600 }}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          </>
        )}

        {/* Project vs Project */}
        {projVs && projVs.length > 0 && (
          <>
            <Divider />
            <Box>
              <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 1 }}>
                Project vs Project Comparison
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Project</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Bugs</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Closed</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Test Cases</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Pass %</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>SLA Breached</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Hours</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {projVs.map((pr) => (
                    <TableRow key={pr.project_id}>
                      <TableCell sx={{ fontWeight: 600 }}>{pr.project_name}</TableCell>
                      <TableCell>{pr.bugs_total}</TableCell>
                      <TableCell>{pr.bugs_closed}</TableCell>
                      <TableCell>{pr.test_cases}</TableCell>
                      <TableCell>{pr.pass_rate_pct}%</TableCell>
                      <TableCell>{pr.sla_breached}</TableCell>
                      <TableCell>{pr.logged_hours}h</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
