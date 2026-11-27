import type { Metadata } from 'next';
import SettingsView from '@/features/admin/settings/components/SettingsView';

export const metadata: Metadata = {
  title: 'Workspace Configuration | INAI Bug Tracker',
};

export default function SettingsPage() {
  return <SettingsView />;
}
