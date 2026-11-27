'use client';

import LoginCard from '@/components/auth/LoginCard';
import { useLogin } from '../hooks/useLogin';

export default function LoginForm() {
  const { login, isLoading, errorMessage, reset } = useLogin();

  return (
    <LoginCard
      title="Super Admin Login"
      subtitle="Platform administration access only"
      notice="This portal is restricted to platform administrators. Unauthorized access attempts are logged."
      footer="INAI Bug Tracker · Platform Administration"
      emailPlaceholder="admin@inaivia.com"
      isLoading={isLoading}
      errorMessage={errorMessage}
      onSubmit={(values) => login(values)}
      onDismissError={reset}
    />
  );
}