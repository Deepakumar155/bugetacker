'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import MasterDataTab from './MasterDataTab';
import FieldDefinitionsTab from './FieldDefinitionsTab';
import WorkflowsTab from './WorkflowsTab';
import NotificationRulesTab from './NotificationRulesTab';

export default function SettingsView() {
  const [tab, setTab] = useState(0);

  return (
    <PageContainer>
      <PageHeader
        title="Workspace Configuration"
        subtitle="Customize workflows, states, master data values, custom fields, and notification preferences"
      />

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Master Data" sx={{ fontSize: 14, fontWeight: 500 }} />
          <Tab label="Custom Fields" sx={{ fontSize: 14, fontWeight: 500 }} />
          <Tab label="Workflows & States" sx={{ fontSize: 14, fontWeight: 500 }} />
          <Tab label="Notification Rules" sx={{ fontSize: 14, fontWeight: 500 }} />
        </Tabs>
      </Box>

      {tab === 0 && <MasterDataTab />}
      {tab === 1 && <FieldDefinitionsTab />}
      {tab === 2 && <WorkflowsTab />}
      {tab === 3 && <NotificationRulesTab />}
    </PageContainer>
  );
}
