import { z } from 'zod';
import { strongPassword } from './tenant.schema';

export const resetPasswordSchema = z.object({
  temporaryPassword: strongPassword,
  requirePasswordReset: z.boolean(),
});

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;