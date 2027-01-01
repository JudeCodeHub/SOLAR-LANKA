import { z } from 'zod';

import { WebAddress } from '../common/limits.js';
import { PaginationSchema } from '../common/pagination.js';

/** Ported from the FastAPI backend's `app/api/schemas/companies.py`. */
export const DISTRICTS = [
  'Ampara',
  'Anuradhapura',
  'Badulla',
  'Batticaloa',
  'Colombo',
  'Galle',
  'Gampaha',
  'Hambantota',
  'Jaffna',
  'Kalutara',
  'Kandy',
  'Kegalle',
  'Kilinochchi',
  'Kurunegala',
  'Mannar',
  'Matale',
  'Matara',
  'Monaragala',
  'Mullaitivu',
  'Nuwara Eliya',
  'Polonnaruwa',
  'Puttalam',
  'Ratnapura',
  'Trincomalee',
  'Vavuniya',
] as const;
export const District = z.enum(DISTRICTS);

export const SERVICES = [
  'installation',
  'maintenance',
  'repair',
  'battery_installation',
  'site_assessment',
] as const;
export const Service = z.enum(SERVICES);

const CompanyName = z.string().trim().min(1).max(255);
const CredentialText = z.string().trim().min(1).max(255);
const CompanyDescription = z.string().trim().min(1).max(2000);
const ContactEmail = z.string().trim().email().max(255);
const ContactPhone = z.string().trim().min(1).max(32);
const Website = WebAddress.pipe(z.string().max(255));
const OfficeAddress = z.string().trim().min(1).max(500);

export const DeclaredCredentialSchema = z
  .object({
    name: CredentialText,
    issuer: CredentialText,
    verificationStatus: z
      .literal('company_declared')
      .default('company_declared'),
  })
  .strict();

function noDuplicates<T>(values: T[]): boolean {
  return values.length === new Set(values).size;
}

export const CompanyCreateSchema = z
  .object({
    name: CompanyName,
    serviceDistricts: z.array(District).min(1).max(25),
    services: z.array(Service).min(1).max(5),
    declaredCredentials: z.array(DeclaredCredentialSchema).max(20).optional(),
    description: CompanyDescription.optional(),
    contactEmail: ContactEmail.optional(),
    contactPhone: ContactPhone.optional(),
    website: Website.optional(),
    officeAddress: OfficeAddress.optional(),
  })
  .strict()
  .refine((body) => noDuplicates(body.serviceDistricts), {
    message: 'Duplicate selections are not allowed',
    path: ['serviceDistricts'],
  })
  .refine((body) => noDuplicates(body.services), {
    message: 'Duplicate selections are not allowed',
    path: ['services'],
  });

/** In an edit, `null` clears an optional text field; leaving it out keeps it. */
export const CompanyProfileUpdateSchema = z
  .object({
    name: CompanyName.optional(),
    serviceDistricts: z.array(District).max(25).optional(),
    services: z.array(Service).max(5).optional(),
    declaredCredentials: z.array(DeclaredCredentialSchema).max(20).optional(),
    description: CompanyDescription.nullable().optional(),
    contactEmail: ContactEmail.nullable().optional(),
    contactPhone: ContactPhone.nullable().optional(),
    website: Website.nullable().optional(),
    officeAddress: OfficeAddress.nullable().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, {
    message:
      'Supply at least one field. Use null to clear a text field and [] to clear a list.',
  })
  .refine(
    (body) =>
      body.serviceDistricts === undefined ||
      noDuplicates(body.serviceDistricts),
    {
      message: 'Duplicate selections are not allowed',
      path: ['serviceDistricts'],
    },
  )
  .refine(
    (body) => body.services === undefined || noDuplicates(body.services),
    {
      message: 'Duplicate selections are not allowed',
      path: ['services'],
    },
  );

export const CompanyReviewDecisionSchema = z
  .object({ outcome: z.enum(['approved', 'rejected']) })
  .strict();

export const DirectoryQuerySchema = PaginationSchema.extend({
  district: District.optional(),
  service: Service.optional(),
});

export type CompanyCreate = z.infer<typeof CompanyCreateSchema>;
export type CompanyProfileUpdate = z.infer<typeof CompanyProfileUpdateSchema>;
export type CompanyReviewDecision = z.infer<typeof CompanyReviewDecisionSchema>;
export type DirectoryQuery = z.infer<typeof DirectoryQuerySchema>;
