import { z } from 'zod';

import { PaginationSchema } from '../common/pagination.js';

export const AuditQuerySchema = PaginationSchema.extend({
  companyId: z.string().uuid().optional(),
}).strict();
export type AuditQuery = z.infer<typeof AuditQuerySchema>;
