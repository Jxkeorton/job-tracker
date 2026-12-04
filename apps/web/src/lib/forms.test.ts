import { describe, expect, it } from 'vitest';
import { createCustomerBodySchema } from '@job-tracker/shared';
import { parseForm, queryString, totalPages } from './forms';

describe('parseForm', () => {
  it('returns parsed data when valid', () => {
    const r = parseForm(createCustomerBodySchema, { name: ' A ', phone: '', email: '' });
    expect(r).toEqual({ ok: true, data: { name: 'A', phone: null, email: null } });
  });

  it('returns the first message per field when invalid', () => {
    const r = parseForm(createCustomerBodySchema, { name: '', email: 'bad' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['email', 'name']);
  });
});

describe('queryString', () => {
  it('skips empty values and encodes the rest', () => {
    expect(queryString({ q: 'a b', page: 2, x: '', y: undefined })).toBe('?q=a+b&page=2');
    expect(queryString({})).toBe('');
  });
});

describe('totalPages', () => {
  it('is at least 1', () => {
    expect(totalPages(0, 20)).toBe(1);
    expect(totalPages(41, 20)).toBe(3);
  });
});
