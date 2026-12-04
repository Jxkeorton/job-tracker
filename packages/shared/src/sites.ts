import { z } from 'zod';
import {
  hasChanges,
  listQuerySchema,
  NO_CHANGES,
  optionalText,
  pageOf,
  requiredText,
} from './common';

const siteFields = {
  customerId: z.uuid('Choose a customer'),
  address: requiredText(300),
  notes: optionalText(2000),
};

export const createSiteBodySchema = z.object(siteFields);
export type CreateSiteBody = z.infer<typeof createSiteBodySchema>;

export const updateSiteBodySchema = z.object(siteFields).partial().refine(hasChanges, NO_CHANGES);
export type UpdateSiteBody = z.infer<typeof updateSiteBodySchema>;

export const siteListQuerySchema = listQuerySchema.extend({ customerId: z.uuid().optional() });
export type SiteListQuery = z.infer<typeof siteListQuerySchema>;

export const siteSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  customerName: z.string(),
  address: z.string(),
  notes: z.string().nullable(),
  createdAt: z.string(),
});
export type Site = z.infer<typeof siteSchema>;

export const sitePageSchema = pageOf(siteSchema);
export type SitePage = z.infer<typeof sitePageSchema>;
