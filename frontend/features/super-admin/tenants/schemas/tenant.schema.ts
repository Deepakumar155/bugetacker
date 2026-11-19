
import { z } from 'zod';

export const strongPassword = z
  .string()
  .min(8, 'Minimum 8 characters')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a special character');

const positiveInt = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || /^[1-9]\d*$/.test(value),
    'Must be 1 or more',
  );

export const createTenantSchema = z.object({
  name: z.string().trim().optional().or(z.literal('')),

  slug: z
    .string()
    .trim()
    .regex(
      /^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Use lowercase letters, numbers and hyphens only',
    )
    .optional(),

  domain: z.string().trim().optional(),

  industry: z
    .string()
    .trim()
    .regex(/^[A-Za-z ]*$/, 'Letters and words only')
    .optional(),

  planId: z.string().optional(),

  maxEmployees: positiveInt.optional(),

  maxAdmins: positiveInt.optional(),

  adminFirstName: z.string().trim().optional(),

  adminLastName: z.string().trim().optional(),

  adminEmail: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .or(z.literal(''))
    .optional(),

  adminPhone: z.string().trim().optional(),

  temporaryPassword: z
    .string()
    .optional()
    .or(z.literal('')),

  requirePasswordReset: z.boolean().optional(),
});

export type CreateTenantValues = z.infer<typeof createTenantSchema>;
