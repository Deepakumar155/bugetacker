'use client';

import LoginCard from '@/components/auth/LoginCard';
import { useTenantLogin } from '../hooks/useTenantLogin';

export default function TenantLoginForm() {
  const { login, isLoading, errorMessage, reset } = useTenantLogin();

  return (
    <LoginCard
      title="Admin Login"
      subtitle="Sign in to your organization workspace"
      notice="Use the credentials shared by your platform administrator. Unauthorized access attempts are logged."
      footer="INAI Sapiens · Bug Tracker"
      emailPlaceholder="admin@yourcompany.com"
      isLoading={isLoading}
      errorMessage={errorMessage}
      onSubmit={(values) => login(values)}
      onDismissError={reset}
    />
  );
}