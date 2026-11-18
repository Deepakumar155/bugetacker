import { z } from 'zod';

const money = (label: string) =>
  z.string().trim().regex(/^\d+(\.\d{1,2})?$/, `${label} must be a valid amount`);

const wholeNumber = (label: string) =>
  z.string().trim().regex(/^\d+$/, `${label} must be 0 or more`);

const positiveInt = (label: string) =>
  z.string().trim().regex(/^[1-9]\d*$/, `${label} must be 1 or more`);

export const createPlanSchema = z.object({
  name: z.string().trim().min(2, 'Plan name is required'),
  code: z
    .string()
    .trim()
    .min(2, 'Code is required')
    .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Use lowercase letters, numbers, - or _'),
  description: z.string().trim().optional(),
  pricePerEmployee: money('Price'),
  basePriceMonthly: money('Base price'),
  basePriceYearly: money('Base price'),
  maxEmployees: positiveInt('Max employees'),
  maxAdmins: positiveInt('Max admins'),
  trialDays: wholeNumber('Trial days'),
  displayOrder: wholeNumber('Display order'),
  isPopular: z.boolean(),
  isCustom: z.boolean(),
  modules: z.array(z.string()).min(1, 'Select at least one module'),
});

export type CreatePlanValues = z.infer<typeof createPlanSchema>;