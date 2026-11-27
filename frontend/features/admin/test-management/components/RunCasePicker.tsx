'use client';

import { useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import InputAdornment from '@mui/material/InputAdornment';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import SearchIcon from '@mui/icons-material/Search';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useTestCases } from '../hooks/useTestCases';
import type { TestCase } from '../types/test-management.types';
import type { Milestone, ProjectModule, Sprint } from '@/features/admin/projects/types/projects.types';

const EMPTY_CASES: TestCase[] = [];
const EMPTY_IDS: string[] = [];

interface Props {
  projectId: string;
  isWaterfall: boolean;
  sprints: Sprint[];
  milestones: Milestone[];
  modules: ProjectModule[];
  selectedIds: string[];
  lockedIds?: string[];
  initialSprintFilter?: string;
  initialMilestoneFilter?: string;
  initialModuleFilter?: string;
  onChange: (ids: string[]) => void;
  onTotalLoaded?: (count: number) => void;
}

export default function RunCasePicker({
  projectId,
  isWaterfall,
  sprints,
  milestones,
  modules,
  selectedIds,
  lockedIds = EMPTY_IDS,
  initialSprintFilter = '',
  initialMilestoneFilter = '',
  initialModuleFilter = '',
  onChange,
  onTotalLoaded,
}: Props) {
  const [sprintFilter, setSprintFilter] = useState(initialSprintFilter);
  const [milestoneFilter, setMilestoneFilter] = useState(initialMilestoneFilter);
  const [moduleFilter, setModuleFilter] = useState(initialModuleFilter);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setSprintFilter(initialSprintFilter);
  }, [initialSprintFilter]);

  useEffect(() => {
    setMilestoneFilter(initialMilestoneFilter);
  }, [initialMilestoneFilter]);

  useEffect(() => {
    setModuleFilter(initialModuleFilter);
  }, [initialModuleFilter]);

  const { data, isLoading } = useTestCases(
    projectId ? { project_id: projectId, limit: 100 } : undefined,
    { enabled: Boolean(projectId) },
  );

  const allCases = (data?.items as TestCase[] | undefined) ?? EMPTY_CASES;

  useEffect(() => {
    if (onTotalLoaded && data) {
      onTotalLoaded(data.total ?? allCases.length);
    }
  }, [data, allCases.length, onTotalLoaded]);

  const filteredModules = useMemo(() => {
    if (isWaterfall) {
      return milestoneFilter
        ? modules.filter((m) => m.milestone_id === milestoneFilter)
        : modules;
    }
    return sprintFilter
      ? modules.filter((m) => m.sprint_id === sprintFilter)
      : modules;
  }, [isWaterfall, sprintFilter, milestoneFilter, modules]);

  const visibleCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCases.filter((tc) => {
      if (isWaterfall && milestoneFilter && tc.milestone_id !== milestoneFilter) {
        return false;
      }
      if (!isWaterfall && sprintFilter && tc.sprint_id !== sprintFilter) {
        return false;
      }
      if (moduleFilter && tc.project_module_id !== moduleFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          tc.case_key,
          tc.title,
          tc.sprint_name,
          tc.milestone_name,
          tc.module_name,
          tc.priority_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allCases, isWaterfall, sprintFilter, milestoneFilter, moduleFilter, search]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const lockedSet = useMemo(() => new Set(lockedIds), [lockedIds]);
  const isCaseRunnable = (tc: TestCase) =>
    tc.allow_test_run !== false && tc.state_category !== 'CLOSED';

  const selectableVisibleCases = useMemo(
    () => visibleCases.filter((tc) => isCaseRunnable(tc)),
    [visibleCases],
  );

  const allVisibleSelected =
    selectableVisibleCases.length > 0 && selectableVisibleCases.every((tc) => selectedSet.has(tc.id));
  const someVisibleSelected =
    selectableVisibleCases.some((tc) => selectedSet.has(tc.id)) && !allVisibleSelected;
  const hasUnlockedSelected = selectedIds.some((id) => !lockedSet.has(id));
  const nonApprovedSelectedCount = useMemo(
    () =>
      allCases.filter(
        (tc) =>
          selectedSet.has(tc.id) &&
          tc.state_category !== 'RESOLVED' &&
          tc.state_category !== 'CLOSED',
      ).length,
    [allCases, selectedSet],
  );

  const toggleCase = (tc: TestCase) => {
    if (lockedSet.has(tc.id) || !isCaseRunnable(tc)) return;
    if (selectedSet.has(tc.id)) {
      onChange(selectedIds.filter((item) => item !== tc.id));
    } else {
      onChange([...selectedIds, tc.id]);
    }
  };

  const handleToggleAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(selectableVisibleCases.map((tc) => tc.id));
      onChange(selectedIds.filter((id) => lockedSet.has(id) || !visibleIds.has(id)));
    } else {
      const next = [...selectedIds];
      const nextSet = new Set(next);
      for (const tc of selectableVisibleCases) {
        if (!nextSet.has(tc.id)) {
          next.push(tc.id);
          nextSet.add(tc.id);
        }
      }
      onChange(next);
    }
  };

  const handleClearUnlocked = () => {
    onChange(selectedIds.filter((id) => lockedSet.has(id)));
  };

  return (
    <Box sx={{ display: 'grid', gap: 1.25 }}>
      {/* Picker Filter Bar */}
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1.2fr' } }}>
        {isWaterfall ? (
          <FormControl size="small" fullWidth>
            <InputLabel shrink>Filter Milestone</InputLabel>
            <Select
              displayEmpty
              notched
              label="Filter Milestone"
              value={milestoneFilter}
              onChange={(e) => {
                setMilestoneFilter(e.target.value as string);
                setModuleFilter('');
              }}
            >
              <MenuItem value="">
                <em>All Milestones</em>
              </MenuItem>
              {milestones.map((ms) => (
                <MenuItem key={ms.id} value={ms.id}>
                  {ms.milestone_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : (
          <FormControl size="small" fullWidth>
            <InputLabel shrink>Filter Sprint</InputLabel>
            <Select
              displayEmpty
              notched
              label="Filter Sprint"
              value={sprintFilter}
              onChange={(e) => {
                setSprintFilter(e.target.value as string);
                setModuleFilter('');
              }}
            >
              <MenuItem value="">
                <em>All Sprints</em>
              </MenuItem>
              {sprints.map((sp) => (
                <MenuItem key={sp.id} value={sp.id}>
                  {sp.sprint_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        <FormControl size="small" fullWidth>
          <InputLabel shrink>Filter Module</InputLabel>
          <Select
            displayEmpty
            notched
            label="Filter Module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as string)}
          >
            <MenuItem value="">
              <em>All Modules</em>
            </MenuItem>
            {filteredModules.map((mod) => (
              <MenuItem key={mod.id} value={mod.id}>
                {mod.module_name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          size="small"
          placeholder="Search cases..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      {/* Selection Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 1,
          py: 0.5,
          borderRadius: '8px',
          bgcolor: 'action.hover',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Checkbox
            size="small"
            checked={allVisibleSelected}
            indeterminate={someVisibleSelected}
            onChange={handleToggleAllVisible}
            disabled={selectableVisibleCases.length === 0}
            slotProps={{ input: { 'aria-label': 'Select all visible test cases' } }}
          />
          <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
            Select all eligible ({selectableVisibleCases.length})
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Chip
            size="small"
            color={selectedIds.length > 0 ? 'primary' : 'default'}
            label={`${selectedIds.length} selected`}
            sx={{ height: 22, fontSize: 11.5, fontWeight: 600 }}
          />
          {hasUnlockedSelected && (
            <Button
              size="small"
              color="inherit"
              onClick={handleClearUnlocked}
              sx={{ textTransform: 'none', fontSize: 12, minWidth: 0 }}
            >
              Clear
            </Button>
          )}
        </Box>
      </Box>

      {/* Scrollable Case List */}
      <Box
        sx={{
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '8px',
          maxHeight: 240,
          overflowY: 'auto',
          position: 'relative',
        }}
      >
        {isLoading && <LinearProgress sx={{ height: 2 }} />}
        {visibleCases.length === 0 && !isLoading ? (
          <Box sx={{ py: 4, textAlign: 'center' }}>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              No test cases match the current filter.
            </Typography>
          </Box>
        ) : (
          visibleCases.map((tc) => {
            const isChecked = selectedSet.has(tc.id);
            const isLocked = lockedSet.has(tc.id);
            const isBlockedByState = !isCaseRunnable(tc);
            const scopeTag = tc.milestone_name || tc.sprint_name;
            return (
              <Box
                key={tc.id}
                onClick={() => toggleCase(tc)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  px: 1.25,
                  py: 0.9,
                  cursor: isLocked || isBlockedByState ? 'default' : 'pointer',
                  opacity: isBlockedByState ? 0.65 : 1,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  '&:last-child': { borderBottom: 0 },
                  bgcolor: isChecked ? 'rgba(59, 130, 246, 0.06)' : 'transparent',
                  '&:hover': { bgcolor: isChecked ? 'rgba(59, 130, 246, 0.1)' : 'action.hover' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flex: 1 }}>
                  {isLocked ? (
                    <Tooltip title="Already executed in this run — cannot remove">
                      <span>
                        <Checkbox size="small" checked disabled />
                      </span>
                    </Tooltip>
                  ) : isBlockedByState ? (
                    <Tooltip title={`${tc.state_name || 'Current state'} — not allowed in test runs`}>
                      <span>
                        <Checkbox size="small" checked={false} disabled />
                      </span>
                    </Tooltip>
                  ) : (
                    <Checkbox
                      size="small"
                      checked={isChecked}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleCase(tc)}
                    />
                  )}
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      {tc.case_key && (
                        <Chip
                          label={tc.case_key}
                          size="small"
                          variant="outlined"
                          sx={{ height: 19, fontSize: 10.5, fontWeight: 700 }}
                        />
                      )}
                      <Typography sx={{ fontSize: 13, fontWeight: 500 }} noWrap>
                        {tc.title}
                      </Typography>
                      {isLocked && (
                        <LockOutlinedIcon sx={{ fontSize: 13.5, color: 'text.disabled' }} />
                      )}
                    </Box>
                    {(scopeTag || tc.module_name) && (
                      <Box sx={{ display: 'flex', gap: 0.5, mt: 0.35, flexWrap: 'wrap' }}>
                        {scopeTag && (
                          <Chip
                            label={scopeTag}
                            size="small"
                            color="primary"
                            variant="outlined"
                            sx={{ height: 18, fontSize: 10 }}
                          />
                        )}
                        {tc.module_name && (
                          <Chip
                            label={tc.module_name}
                            size="small"
                            variant="outlined"
                            sx={{ height: 18, fontSize: 10 }}
                          />
                        )}
                      </Box>
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                  <Chip
                    label={tc.state_name || 'Draft'}
                    size="small"
                    variant="outlined"
                    sx={{
                      height: 20,
                      fontSize: 10.5,
                      fontWeight: 600,
                      borderColor: tc.state_color || 'divider',
                    }}
                  />
                  {tc.priority_name && (
                    <Chip
                      label={tc.priority_name}
                      size="small"
                      sx={{ height: 20, fontSize: 10.5, textTransform: 'capitalize' }}
                    />
                  )}
                </Box>
              </Box>
            );
          })
        )}
      </Box>
      {nonApprovedSelectedCount > 0 && (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          Note: {nonApprovedSelectedCount} selected case(s) are still Draft or In Review.
        </Typography>
      )}
    </Box>
  );
}
