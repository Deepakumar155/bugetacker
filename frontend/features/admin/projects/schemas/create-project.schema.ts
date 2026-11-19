import { z } from 'zod';

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(100, 'Maximum 100 characters'),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'Use 2-10 letters or numbers, starting with a letter'),
  description: z.string().trim().max(500, 'Maximum 500 characters'),
  status: z.enum(['active', 'on_hold', 'completed']),
});

export type CreateProjectValues = z.infer<typeof createProjectSchema>;