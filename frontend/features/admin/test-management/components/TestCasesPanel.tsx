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
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { getInitials } from '@/lib/utils';
import { useTestCases } from '../hooks/useTestCases';
import type { TestCase, TestSuite } from '../types/test-management.types';
import CreateTestCaseModal from './CreateTestCaseModal';
import TestCaseDetailDrawer from './TestCaseDetailDrawer';

interface Props {
  selectedSuite: TestSuite | null;
  projectId?: string;
}

export default function TestCasesPanel({ selectedSuite, projectId }: Props) {
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<TestCase | null>(null);

  const { data, isLoading } = useTestCases({
    suite_id: selectedSuite?.id || undefined,
    project_id: projectId || undefined,
  });

  const testCases = (data?.items ?? []) as TestCase[];

  return (
    <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 18 }}>
            {selectedSuite ? selectedSuite.name : 'All Test Cases'}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {selectedSuite?.description || 'Select a suite on the left or view all cases'}
          </Typography>
        </Box>
        <Button
          startIcon={<AddIcon />}
          onClick={() => setCreateOpen(true)}
          sx={{ py: 0.75, px: 2, fontSize: 13 }}
        >
          New Case
        </Button>
      </Box>

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Title
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Priority
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Type
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 150 }}>
                  Created By
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Created
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {testCases.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      title="No test cases found"
                      description="Create a test case to begin test specifications"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                testCases.map((tc) => (
                  <TableRow
                    key={tc.id}
                    hover
                    onClick={() => setSelectedCase(tc)}
                    sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                  >
                    <TableCell sx={{ py: 1.5, fontSize: 14 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {tc.case_key && (
                          <Chip
                            label={tc.case_key}
                            size="small"
                            color="default"
                            variant="outlined"
                            sx={{ height: 20, fontSize: 10.5, fontWeight: 600 }}
                          />
                        )}
                        <Typography sx={{ fontWeight: 500, fontSize: 14 }}>{tc.title}</Typography>
                      </Box>
                      {tc.description && (
                        <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', maxWidth: 350, mt: 0.25 }}>
                          {tc.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      <Chip
                        label={tc.priority || 'medium'}
                        size="small"
                        sx={{ fontSize: 11, height: 22, textTransform: 'capitalize' }}
                      />
                    </TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      <Chip
                        label={tc.test_type || 'MANUAL'}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: 11, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Avatar sx={{ width: 24, height: 24, fontSize: 11, bgcolor: 'primary.main' }}>
                          {getInitials(tc.created_by_name || 'Admin')}
                        </Avatar>
                        <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                          {tc.created_by_name || 'Admin'}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                      {tc.created_at ? new Date(tc.created_at).toLocaleDateString() : '—'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <CreateTestCaseModal
        suiteId={selectedSuite?.id}
        projectId={projectId}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      <TestCaseDetailDrawer
        testCase={selectedCase}
        open={!!selectedCase}
        onClose={() => setSelectedCase(null)}
      />
    </Box>
  );
}
