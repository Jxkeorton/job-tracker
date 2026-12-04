import { z } from 'zod';

export const roleSchema = z.enum(['owner', 'office', 'worker']);
export type Role = z.infer<typeof roleSchema>;

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const passwordSchema = z.string().min(8).max(128);
const nameSchema = z.string().trim().min(1).max(100);

export const registerBodySchema = z.object({
  firmName: nameSchema,
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const refreshBodySchema = z.object({ refreshToken: z.string().min(1).max(512) });
export type RefreshBody = z.infer<typeof refreshBodySchema>;

export const inviteBodySchema = z.object({
  name: nameSchema,
  email: emailSchema,
  role: z.enum(['office', 'worker']),
});
export type InviteBody = z.infer<typeof inviteBodySchema>;

export const userSchema = z.object({
  id: z.uuid(),
  tenantId: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: roleSchema,
});
export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  /** Access token lifetime in seconds. */
  expiresIn: z.number().int(),
  user: userSchema,
  tenantName: z.string(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const userListResponseSchema = z.object({ users: z.array(userSchema) });
export type UserListResponse = z.infer<typeof userListResponseSchema>;

export const inviteResponseSchema = z.object({
  user: userSchema,
  /** Shown once. The invitee should change it; there is no email delivery yet. */
  temporaryPassword: z.string(),
});
export type InviteResponse = z.infer<typeof inviteResponseSchema>;

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
