'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import Button from '@/components/ui/Button/Button';
import Modal from '@/components/ui/Modal/Modal';
import { useToast } from '@/components/feedback/Toast/Toast';
import { useDebounce } from '@/hooks/useDebounce';
import { getErrorMessage } from '@/lib/api-error';
import { useTenants } from '@/features/super-admin/tenants/hooks/useTenants';
import {
  useDeleteDemoUser,
  useDemoUsers,
  useExpireDemoUserNow,
  useToggleDemoUserStatus,
} from '../hooks/useDemoUsers';
import type { DemoUser, DemoUserStatusFilter } from '../types/demo-users.types';
import DemoUserStats from './DemoUserStats';
import DemoUserFilters from './DemoUserFilters';
import DemoUsersTable from './DemoUsersTable';
import CreateDemoUserModal from './CreateDemoUserModal';
import EditDemoUserModal from './EditDemoUserModal';
import ExtendDemoUserModal from './ExtendDemoUserModal';
import ResetDemoPasswordModal from './ResetDemoPasswordModal';

export default function DemoUsersView() {
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [tenantId, setTenantId] = useState('all');
  const [status, setStatus] = useState<DemoUserStatusFilter>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<DemoUser | null>(null);
  const [extendTarget, setExtendTarget] = useState<DemoUser | null>(null);
  const [resetTarget, setResetTarget] = useState<DemoUser | null>(null);
  const [expireTarget, setExpireTarget] = useState<DemoUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DemoUser | null>(null);

  const debouncedSearch = useDebounce(search, 350);

  const { data: tenantsData } = useTenants({
    page: 1,
    limit: 100,
    search: '',
    planId: 'all',
    status: 'all',
  });
  const tenants = tenantsData?.items ?? [];

  const { data, isFetching, isError, refetch } = useDemoUsers({
    page,
    limit: pageSize,
    search: debouncedSearch,
    tenantId,
    status,
  });

  const toggle = useToggleDemoUserStatus();
  const expireNow = useExpireDemoUserNow();
  const deleteMutation = useDeleteDemoUser();

  const togglingId = toggle.isPending ? (toggle.variables?.id ?? null) : null;

  const handleToggle = (user: DemoUser) => {
    const next = !user.isActive;
    toggle.mutate(
      { id: user.id, isActive: next },
      {
        onSuccess: () => toast.success(`${user.email} ${next ? 'activated' : 'deactivated'}`),
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleCopyEmail = async (user: DemoUser) => {
    try {
      await navigator.clipboard.writeText(user.email);
      toast.success(`Copied ${user.email}`);
    } catch {
      toast.error('Could not copy email');
    }
  };

  const handleConfirmExpire = () => {
    if (!expireTarget) return;
    expireNow.mutate(expireTarget.id, {
      onSuccess: () => {
        toast.success(`Demo login "${expireTarget.email}" expired immediately`);
        setExpireTarget(null);
      },
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.success(`Demo login "${deleteTarget.email}" deleted`);
        setDeleteTarget(null);
      },
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Demo Logins"
        subtitle="Create time-limited demo user accounts for tenant workspaces and control expiry durations"
        action={
          <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
            Create Demo Login
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <DemoUserStats />

        <DemoUserFilters
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          tenantId={tenantId}
          onTenantChange={(v) => {
            setTenantId(v);
            setPage(1);
          }}
          status={status}
          onStatusChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          tenants={tenants}
        />

        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load demo logins.
          </Alert>
        )}

        <Box>
          <DemoUsersTable
            demoUsers={data?.items ?? []}
            loading={isFetching}
            togglingId={togglingId}
            onToggleStatus={handleToggle}
            onExtend={setExtendTarget}
            onEdit={setEditTarget}
            onResetPassword={setResetTarget}
            onExpireNow={setExpireTarget}
            onDelete={setDeleteTarget}
            onCopyEmail={handleCopyEmail}
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data?.total ?? 0}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </Box>
      </Box>

      <CreateDemoUserModal open={createOpen} tenants={tenants} onClose={() => setCreateOpen(false)} />
      <EditDemoUserModal open={!!editTarget} demoUser={editTarget} onClose={() => setEditTarget(null)} />
      <ExtendDemoUserModal open={!!extendTarget} demoUser={extendTarget} onClose={() => setExtendTarget(null)} />
      <ResetDemoPasswordModal open={!!resetTarget} demoUser={resetTarget} onClose={() => setResetTarget(null)} />

      <Modal
        open={!!expireTarget}
        onClose={() => setExpireTarget(null)}
        title="Expire Demo Login Now"
        width={460}
      >
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Are you sure you want to expire{' '}
            <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
              {expireTarget?.email}
            </Box>{' '}
            immediately? Any active session will be revoked and further logins will be blocked.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
            <Button variant="outlined" color="inherit" onClick={() => setExpireTarget(null)}>
              Cancel
            </Button>
            <Button color="warning" loading={expireNow.isPending} onClick={handleConfirmExpire}>
              Expire Now
            </Button>
          </Box>
        </Box>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Demo Login"
        width={460}
      >
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Delete demo account{' '}
            <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
              {deleteTarget?.email}
            </Box>
            ? If this demo user has already created issues or workspace activity, expire or deactivate it instead.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
            <Button variant="outlined" color="inherit" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button color="error" loading={deleteMutation.isPending} onClick={handleConfirmDelete}>
              Delete
            </Button>
          </Box>
        </Box>
      </Modal>
    </PageContainer>
  );
}
