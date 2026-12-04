import { z } from 'zod';
import { hasChanges, NO_CHANGES, optionalText, pageOf, requiredText } from './common';

const customerFields = {
  name: requiredText(100),
  phone: optionalText(40),
  email: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().toLowerCase().pipe(z.email().max(254)).nullable().optional(),
  ),
};

export const createCustomerBodySchema = z.object(customerFields);
export type CreateCustomerBody = z.infer<typeof createCustomerBodySchema>;

export const updateCustomerBodySchema = z
  .object(customerFields)
  .partial()
  .refine(hasChanges, NO_CHANGES);
export type UpdateCustomerBody = z.infer<typeof updateCustomerBodySchema>;

export const customerSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  createdAt: z.string(),
});
export type Customer = z.infer<typeof customerSchema>;

export const customerPageSchema = pageOf(customerSchema);
export type CustomerPage = z.infer<typeof customerPageSchema>;
