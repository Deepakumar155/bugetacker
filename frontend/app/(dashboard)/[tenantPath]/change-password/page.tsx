import type { Metadata } from 'next';
import ChangePasswordForm from '@/features/admin/auth/components/ChangePasswordForm';

export const metadata: Metadata = {
  title: 'Change Password | INAI Bug Tracer',
};

export default function ChangePasswordPage() {
  return <ChangePasswordForm />;
}