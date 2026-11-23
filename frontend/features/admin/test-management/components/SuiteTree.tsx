'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderIcon from '@mui/icons-material/Folder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import CircularProgress from '@mui/material/CircularProgress';
import { useTestSuites } from '../hooks/useTestSuites';
import type { TestSuite } from '../types/test-management.types';

interface Props {
  selectedId: string | null;
  onSelect: (suite: TestSuite) => void;
  projectId?: string;
}

function SuiteItem({ suite, selectedId, onSelect, depth = 0 }: {
  suite: TestSuite;
  selectedId: string | null;
  onSelect: (s: TestSuite) => void;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = suite.children && suite.children.length > 0;

  return (
    <>
      <ListItemButton
        selected={selectedId === suite.id}
        onClick={() => { onSelect(suite); if (hasChildren) setExpanded((e) => !e); }}
        sx={{ pl: 2 + depth * 2, py: 0.75, borderRadius: 1, mx: 0.5 }}
      >
        {hasChildren ? (
          expanded ? <FolderOpenIcon sx={{ fontSize: 16, mr: 1, color: 'primary.main' }} />
            : <FolderIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
        ) : (
          <FolderIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary', opacity: 0.6 }} />
        )}
        <ListItemText
          primary={suite.name}
          slotProps={{ primary: { sx: { fontSize: 13, fontWeight: selectedId === suite.id ? 600 : 400 } } }}
        />
        {hasChildren && (
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); setExpanded((x) => !x); }}>
            {expanded ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
          </IconButton>
        )}
      </ListItemButton>
      {hasChildren && (
        <Collapse in={expanded}>
          {suite.children!.map((child) => (
            <SuiteItem key={child.id} suite={child} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          ))}
        </Collapse>
      )}
    </>
  );
}

export default function SuiteTree({ selectedId, onSelect, projectId }: Props) {
  const { data, isLoading } = useTestSuites(projectId ? { project_id: projectId } : undefined);
  const suites = (data?.items ?? []) as TestSuite[];

  if (isLoading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={20} /></Box>;
  }

  if (suites.length === 0) {
    return <Typography sx={{ p: 2, fontSize: 13, color: 'text.secondary' }}>No suites yet.</Typography>;
  }

  return (
    <List dense disablePadding>
      {suites.map((suite) => (
        <SuiteItem key={suite.id} suite={suite} selectedId={selectedId} onSelect={onSelect} />
      ))}
    </List>
  );
}
