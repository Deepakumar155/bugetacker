'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Card from '@/components/ui/Card/Card';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Alert from '@mui/material/Alert';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import SecurityIcon from '@mui/icons-material/Security';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useRoles, useDeleteRole } from '../hooks/useRoles';
import CreateRoleModal from './CreateRoleModal';
import EditRoleModal from './EditRoleModal';
import type { Role } from '../types/roles.types';

export default function RolesView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManageRoles = canAny(PERMISSIONS.rolesManage);

  const { data: roles = [], isLoading, isError, refetch } = useRoles();
  const deleteMutation = useDeleteRole();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);

  const handleDelete = (role: Role) => {
    if (role.is_system) {
      toast.error('The default workspace Admin role cannot be deleted.');
      return;
    }
    if (role.users_count > 0) {
      toast.error(`Cannot delete role "${role.role_name}": ${role.users_count} user(s) are currently assigned to it.`);
      return;
    }
    if (confirm(`Are you sure you want to delete the custom role "${role.role_name}"?`)) {
      deleteMutation.mutate(role.id, {
        onSuccess: () => toast.success(`Role "${role.role_name}" deleted`),
        onError: (err) => toast.error(getErrorMessage(err)),
      });
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Roles & Permissions"
        subtitle="Create custom roles and control who can access features enabled by your organization's subscription plan. The workspace Tenant Admin role is fixed and managed by the Super Administrator."
        action={
          canManageRoles ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setCreateOpen(true)}
              sx={{ py: 1, px: 2.5, fontSize: 14 }}
            >
              Create Role
            </Button>
          ) : undefined
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {isError && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Retry</Button>}>
            Could not load roles and permissions.
          </Alert>
        )}

        <Card sx={{ position: 'relative', overflow: 'hidden' }}>
          {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
          <TableContainer>
            <Table sx={{ minWidth: 800 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Role Name</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Description</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Assigned Users</TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Permissions Granted</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {roles.map((r) => {
                  const permKeys = Object.keys(r.permissions ?? {}).filter((k) => r.permissions[k]);
                  const hasAdminBypass = r.permissions?.admin || r.permissions?.['*'];

                  return (
                    <TableRow key={r.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell sx={{ py: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                          <SecurityIcon sx={{ fontSize: 20, color: r.is_system ? 'text.secondary' : 'primary.main' }} />
                          <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{r.role_name}</Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={r.is_system ? 'Workspace Default' : 'Custom Role'}
                          size="small"
                          color={r.is_system ? 'default' : 'primary'}
                          variant={r.is_system ? 'filled' : 'outlined'}
                          sx={{ fontSize: 11, height: 22 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, color: 'text.secondary', maxWidth: 260 }}>
                        {r.description || '—'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={`${r.users_count} user${r.users_count === 1 ? '' : 's'}`}
                          size="small"
                          sx={{ fontSize: 11, height: 22 }}
                        />
                      </TableCell>
                      <TableCell>
                        {hasAdminBypass ? (
                          <Chip label="Full Admin Access (*)" size="small" color="success" sx={{ fontSize: 11, height: 22 }} />
                        ) : (
                          <Chip
                            label={`${permKeys.length} permission${permKeys.length === 1 ? '' : 's'}`}
                            size="small"
                            variant="outlined"
                            color={permKeys.length > 0 ? 'info' : 'default'}
                            sx={{ fontSize: 11, height: 22 }}
                          />
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5 }}>
                          {!r.is_system ? (
                            canManageRoles ? (
                              <>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<EditOutlinedIcon />}
                                  onClick={() => setEditingRole(r)}
                                  sx={{ textTransform: 'none', fontSize: 12, py: 0.5 }}
                                >
                                  Edit Permissions
                                </Button>
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleDelete(r)}
                                  title="Delete Role"
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </>
                            ) : (
                              <Chip label="Read Only" size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                            )
                          ) : (
                            <Chip
                              label="Fixed · Super Admin Plan"
                              size="small"
                              variant="outlined"
                              sx={{
                                fontSize: 11,
                                height: 24,
                                color: 'text.secondary',
                                bgcolor: 'action.hover',
                                borderColor: 'divider',
                                fontWeight: 500,
                              }}
                            />
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </Box>

      {canManageRoles && <CreateRoleModal open={createOpen} onClose={() => setCreateOpen(false)} />}
      {canManageRoles && <EditRoleModal role={editingRole} open={Boolean(editingRole)} onClose={() => setEditingRole(null)} />}
    </PageContainer>
  );
}
