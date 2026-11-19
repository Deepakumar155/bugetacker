import { z } from 'zod';

export const strongPassword = z
  .string()
  .min(8, 'Minimum 8 characters')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a special character');

export const optionalPhone = z
  .string()
  .trim()
  .regex(/^$|^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');