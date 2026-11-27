'use client';

import { useState, useEffect, useMemo } from 'react';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import MasterDataTab from './MasterDataTab';
import FieldDefinitionsTab from './FieldDefinitionsTab';
import WorkflowsTab from './WorkflowsTab';
import NotificationRulesTab from './NotificationRulesTab';
import SlaSettingsTab from './SlaSettingsTab';

type SettingsTabKey = 'master_data' | 'fields' | 'workflows' | 'notifications' | 'sla';

export default function SettingsView() {
  const { canAny } = useTenantPermissions();
  const canViewMasterData = canAny(PERMISSIONS.masterDataView);
  const canViewWorkflows = canAny(PERMISSIONS.workflowsView);
  const canViewNotificationRules = canAny(PERMISSIONS.notificationRulesView);

  const visibleTabs = useMemo(() => {
    const list: Array<{ key: SettingsTabKey; label: string }> = [];
    if (canViewMasterData) {
      list.push({ key: 'master_data', label: 'Master Data' });
      list.push({ key: 'fields', label: 'Custom Fields' });
    }
    if (canViewWorkflows) {
      list.push({ key: 'workflows', label: 'Workflows & States' });
    }
    if (canViewNotificationRules) {
      list.push({ key: 'notifications', label: 'Notification Rules' });
    }
    if (canViewWorkflows) {
      list.push({ key: 'sla', label: 'SLA & Reopen Policy' });
    }
    return list;
  }, [canViewMasterData, canViewWorkflows, canViewNotificationRules]);

  const [tab, setTab] = useState<SettingsTabKey>('master_data');
  const resolvedTab: SettingsTabKey =
    visibleTabs.some((t) => t.key === tab) ? tab : (visibleTabs[0]?.key ?? 'master_data');

  useEffect(() => {
    if (resolvedTab !== tab) setTab(resolvedTab);
  }, [resolvedTab, tab]);

  return (
    <PageContainer>
      <PageHeader
        title="Workspace Configuration"
        subtitle="Customize workflows, states, master data values, custom fields, and notification preferences"
      />

      {visibleTabs.length > 0 && (
        <>
          <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3 }}>
            <Tabs value={resolvedTab} onChange={(_, v) => setTab(v as SettingsTabKey)}>
              {visibleTabs.map((t) => (
                <Tab key={t.key} value={t.key} label={t.label} sx={{ fontSize: 14, fontWeight: 500 }} />
              ))}
            </Tabs>
          </Box>

          {resolvedTab === 'master_data' && canViewMasterData && <MasterDataTab />}
          {resolvedTab === 'fields' && canViewMasterData && <FieldDefinitionsTab />}
          {resolvedTab === 'workflows' && canViewWorkflows && <WorkflowsTab />}
          {resolvedTab === 'notifications' && canViewNotificationRules && <NotificationRulesTab />}
          {resolvedTab === 'sla' && canViewWorkflows && <SlaSettingsTab />}
        </>
      )}
    </PageContainer>
  );
}
