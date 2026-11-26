'use client';

import { useState, useEffect } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateUser } from '@/api/users.api';
import { useRoles } from '../../roles/hooks/useRoles';
import type { TenantUser } from '../types/users.types';
import type { Role } from '../../roles/types/roles.types';

interface Props {
  user: TenantUser | null;
  open: boolean;
  onClose: () => void;
}

export default function EditUserModal({ user, open, onClose }: Props) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: roles = [] } = useRoles({ enabled: open });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
      setPhone(user.phone ?? '');
      const matchedRole = roles.find((r) => r.role_name.toLowerCase() === user.role.toLowerCase()) ?? null;
      setSelectedRole(matchedRole);
    }
  }, [user, roles]);

  const mutation = useMutation({
    mutationFn: (data: Parameters<typeof updateUser>[1]) => updateUser(user!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
      toast.success(`${firstName} ${lastName} updated`);
      handleClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleClose = () => {
    setError(''); mutation.reset(); onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) { setError('First name is required'); return; }
    setError('');
    mutation.mutate({
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone_number: phone.trim() || undefined,
      role_id: selectedRole?.id,
    });
  };

  return (
    <Modal open={open} onClose={handleClose} title={`Edit User: ${user?.name ?? ''}`} width={520}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <TextField label="First Name *" size="small" fullWidth value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <TextField label="Last Name" size="small" fullWidth value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </Box>

        <TextField
          label="Phone Number"
          size="small" fullWidth
          placeholder="+91 9876543210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <Autocomplete
          size="small"
          options={roles}
          getOptionLabel={(r) => r?.role_name ?? ''}
          value={selectedRole}
          onChange={(_, val) => setSelectedRole(val)}
          renderInput={(params) => <TextField {...params} label="Role" />}
        />

        <ModalActions onCancel={handleClose} submitLabel="Save Changes" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
