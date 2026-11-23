import { z } from 'zod';
import { optionalPhone, strongPassword } from '@/lib/validation';

export const createUserSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100, 'Maximum 100 characters'),
  lastName: z.string().trim().min(1, 'Last name is required').max(100, 'Maximum 100 characters'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  phone: optionalPhone,
  role: z.string().trim().min(1, 'Role is required'),
  temporaryPassword: strongPassword,
  requirePasswordReset: z.boolean(),
});

export type CreateUserValues = z.infer<typeof createUserSchema>;