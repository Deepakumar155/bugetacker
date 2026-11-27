import type { Metadata } from 'next';
import ChangePasswordForm from '@/features/admin/auth/components/ChangePasswordForm';

export const metadata: Metadata = {
  title: 'Change Password | INAI Bug Tracker',
};

export default function ChangePasswordPage() {
  return <ChangePasswordForm />;
}