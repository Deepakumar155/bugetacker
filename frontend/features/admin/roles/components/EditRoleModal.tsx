'use client';

import { useState, useEffect } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { usePermissions, useUpdateRole } from '../hooks/useRoles';
import type { Role } from '../types/roles.types';

interface Props {
  role: Role | null;
  open: boolean;
  onClose: () => void;
}

export default function EditRoleModal({ role, open, onClose }: Props) {
  const toast = useToast();
  const mutation = useUpdateRole();
  const { data: permissionGroups = [] } = usePermissions();

  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (role) {
      setRoleName(role.role_name);
      setDescription(role.description ?? '');
      setSelectedPermissions(role.permissions ?? {});
    }
  }, [role]);

  const handleClose = () => {
    setError('');
    mutation.reset();
    onClose();
  };

  const togglePermission = (key: string) => {
    setSelectedPermissions((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = true;
      }
      return next;
    });
  };

  const toggleCategory = (keys: string[]) => {
    const allSelected = keys.every((k) => selectedPermissions[k]);
    setSelectedPermissions((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        if (allSelected) {
          delete next[k];
        } else {
          next[k] = true;
        }
      });
      return next;
    });
  };

  const activeCount = Object.keys(selectedPermissions).filter((k) => selectedPermissions[k]).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    if (!roleName.trim()) {
      setError('Role name is required');
      return;
    }
    setError('');
    mutation.mutate(
      {
        id: role.id,
        data: {
          role_name: roleName.trim(),
          description: description.trim() || undefined,
          permissions: selectedPermissions,
        },
      },
      {
        onSuccess: () => {
          toast.success(`Role "${roleName.trim()}" updated successfully`);
          handleClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title={`Edit Role: ${role?.role_name ?? ''}`} width={720}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        {role?.is_system && (
          <Alert severity="info">
            This is the primary Workspace Admin role. Its permissions can be customized, but the role name is protected.
          </Alert>
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <TextField
            label="Role Name *"
            fullWidth
            size="small"
            disabled={role?.is_system}
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
          />
          <TextField
            label="Description"
            fullWidth
            size="small"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Permissions Matrix
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              Toggle access privileges for this role
            </Typography>
          </Box>
          <Chip
            label={`${activeCount} permission${activeCount === 1 ? '' : 's'} granted`}
            size="small"
            color={activeCount > 0 ? 'primary' : 'default'}
          />
        </Box>

        {/* Permission Categories */}
        <Box sx={{ maxHeight: 380, overflowY: 'auto', display: 'grid', gap: 1.5, pr: 0.5 }}>
          {permissionGroups.map((group) => {
            const groupKeys = group.permissions.map((p) => p.key);
            const countInGroup = groupKeys.filter((k) => selectedPermissions[k]).length;
            const allSelected = groupKeys.length > 0 && countInGroup === groupKeys.length;

            return (
              <Accordion key={group.category} defaultExpanded={countInGroup > 0} variant="outlined" sx={{ '&:before': { display: 'none' } }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', mr: 2 }}>
                    <Box>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>{group.category}</Typography>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{group.description}</Typography>
                    </Box>
                    <Chip
                      label={`${countInGroup}/${groupKeys.length}`}
                      size="small"
                      color={countInGroup > 0 ? 'primary' : 'default'}
                      variant="outlined"
                      sx={{ height: 20, fontSize: 11 }}
                    />
                  </Box>
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0, pb: 1.5 }}>
                  <Button
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCategory(groupKeys);
                    }}
                    sx={{ textTransform: 'none', fontSize: 11.5, mb: 1, py: 0.25, px: 1 }}
                  >
                    {allSelected ? 'Deselect All in Category' : 'Select All in Category'}
                  </Button>
                  <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                    {group.permissions.map((p) => (
                      <FormControlLabel
                        key={p.key}
                        control={
                          <Checkbox
                            size="small"
                            checked={Boolean(selectedPermissions[p.key])}
                            onChange={() => togglePermission(p.key)}
                          />
                        }
                        label={
                          <Box>
                            <Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>{p.label}</Typography>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{p.description}</Typography>
                          </Box>
                        }
                        sx={{ alignItems: 'flex-start', py: 0.5, m: 0 }}
                      />
                    ))}
                  </Box>
                </AccordionDetails>
              </Accordion>
            );
          })}
        </Box>

        <ModalActions onCancel={handleClose} submitLabel="Save Changes" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
