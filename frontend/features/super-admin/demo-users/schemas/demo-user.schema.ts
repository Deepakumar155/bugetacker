import { z } from 'zod';
import { strongPassword } from '@/features/super-admin/tenants/schemas/tenant.schema';

const durationValueSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d*$/, 'Must be at least 1');

export const durationUnitSchema = z.enum(['minutes', 'hours', 'days']);

export const createDemoUserSchema = z.object({
  tenantId: z.string().min(1, 'Select a tenant workspace'),
  roleId: z.string().min(1, 'Select a role'),
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: strongPassword,
  durationValue: durationValueSchema,
  durationUnit: durationUnitSchema,
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  mustChangePassword: z.boolean(),
});

export type CreateDemoUserValues = z.infer<typeof createDemoUserSchema>;

export const editDemoUserSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  roleId: z.string().min(1, 'Select a role'),
  isActive: z.boolean(),
  updateExpiry: z.boolean(),
  durationValue: z.string().trim().optional().or(z.literal('')),
  durationUnit: durationUnitSchema,
  notes: z.string().trim().max(500).optional().or(z.literal('')),
}).superRefine((val, ctx) => {
  if (val.updateExpiry && !/^[1-9]\d*$/.test((val.durationValue ?? '').trim())) {
    ctx.addIssue({
      code: 'custom',
      path: ['durationValue'],
      message: 'Enter a valid duration (1 or more)',
    });
  }
});

export type EditDemoUserValues = z.infer<typeof editDemoUserSchema>;

export const extendDemoUserSchema = z.object({
  durationValue: durationValueSchema,
  durationUnit: durationUnitSchema,
  fromNow: z.boolean(),
  reactivate: z.boolean(),
});

export type ExtendDemoUserValues = z.infer<typeof extendDemoUserSchema>;

export const resetDemoPasswordSchema = z.object({
  password: strongPassword,
  requirePasswordReset: z.boolean(),
});

export type ResetDemoPasswordValues = z.infer<typeof resetDemoPasswordSchema>;
