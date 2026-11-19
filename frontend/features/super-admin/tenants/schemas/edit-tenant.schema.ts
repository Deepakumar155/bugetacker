import { z } from 'zod';

const positiveInt = (label: string) =>
  z.string().trim().regex(/^[1-9]\d*$/, `${label} must be 1 or more`);

export const editTenantSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Tenant name is required')
      .regex(/^[A-Za-z0-9 &.,'()-]+$/, 'Only letters, numbers, spaces and company symbols are allowed'),
    adminEmail: z.string().trim().min(1, 'Admin email is required').email('Enter a valid email address'),
    adminPhone: z
      .string()
      .trim()
      .regex(/^$|^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
    industry: z.string().trim().regex(/^[A-Za-z ]*$/, 'Letters and words only'),
    domain: z
      .string()
      .trim()
      .regex(/^$|^(?!-)([a-z0-9-]+\.)+[a-z]{2,}$/i, 'Enter a valid domain, e.g. company.com'),
    planId: z.string().min(1, 'Select a plan'),
    maxEmployees: positiveInt('Max employees'),
    maxAdmins: positiveInt('Max admins'),
    status: z.enum(['active', 'inactive']),
  })
  .refine((v) => Number(v.maxAdmins) <= Number(v.maxEmployees), {
    message: 'Cannot exceed max employees',
    path: ['maxAdmins'],
  });

export type EditTenantValues = z.infer<typeof editTenantSchema>;