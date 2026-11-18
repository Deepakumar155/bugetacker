import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Minimum 8 characters')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a special character');

const positiveInt = (label: string) =>
  z.string().trim().regex(/^[1-9]\d*$/, `${label} must be 1 or more`);

export const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Tenant name is required'),
  slug: z
    .string()
    .trim()
    .min(2, 'Slug is required')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens only'),
  domain: z.string().trim().optional(),
  industry: z.string().trim().regex(/^[A-Za-z ]*$/, 'Letters and words only').optional(),
  planId: z.string().min(1, 'Select a plan'),
  maxEmployees: positiveInt('Max employees'),
  maxAdmins: positiveInt('Max admins'),
  adminFirstName: z.string().trim().min(1, 'First name is required'),
  adminLastName: z.string().trim().min(1, 'Last name is required'),
  adminEmail: z.string().trim().min(1, 'Admin email is required').email('Enter a valid email address'),
  adminPhone: z.string().trim().optional(),
  temporaryPassword: strongPassword,
  requirePasswordReset: z.boolean(),
});

export type CreateTenantValues = z.infer<typeof createTenantSchema>;