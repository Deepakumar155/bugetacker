import { redirect } from 'next/navigation';
import { ROUTES } from '@/lib/constant';

export default function HomePage() {
  redirect(ROUTES.superAdmin.login);
}