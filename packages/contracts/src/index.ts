import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Shared enums (mirrors the Prisma schema)                            */
/* ------------------------------------------------------------------ */

export const AREAS = ['DHAKA', 'GAZIPUR', 'NARAYANGANJ'] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABELS: Record<Area, string> = {
  DHAKA: 'Dhaka',
  GAZIPUR: 'Gazipur',
  NARAYANGANJ: 'Narayanganj',
};

export const LISTING_TYPES = ['FREE', 'PAID', 'BORROW'] as const;
export type ListingType = (typeof LISTING_TYPES)[number];
export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  FREE: 'Free',
  PAID: 'Paid',
  BORROW: 'Borrow',
};

export const CATEGORIES = [
  'BOOKS',
  'ELECTRONICS',
  'FURNITURE',
  'CLOTHING',
  'KITCHEN',
  'BABY_KIDS',
  'SPORTS',
  'TOOLS',
  'MEDICAL',
  'STATIONERY',
  'TOYS',
  'OTHER',
] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  BOOKS: 'Books',
  ELECTRONICS: 'Electronics',
  FURNITURE: 'Furniture',
  CLOTHING: 'Clothing',
  KITCHEN: 'Kitchen',
  BABY_KIDS: 'Baby & kids',
  SPORTS: 'Sports',
  TOOLS: 'Tools',
  MEDICAL: 'Medical aids',
  STATIONERY: 'Stationery',
  TOYS: 'Toys',
  OTHER: 'Other',
};

export const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_LABELS: Record<Condition, string> = {
  NEW: 'New',
  LIKE_NEW: 'Like new',
  GOOD: 'Good',
  FAIR: 'Fair',
};

export const LISTING_STATUSES = ['PUBLISHED', 'PAUSED', 'RESERVED', 'ON_LOAN', 'COMPLETED', 'REMOVED'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Member-facing label for a listing status (Paid ends as Sold, Free as Handed over). */
export function listingStatusLabel(status: ListingStatus, type: ListingType): string {
  switch (status) {
    case 'PUBLISHED':
      return 'Available';
    case 'PAUSED':
      return 'Paused';
    case 'RESERVED':
      return 'Reserved';
    case 'ON_LOAN':
      return 'On loan';
    case 'COMPLETED':
      return type === 'PAID' ? 'Sold' : type === 'FREE' ? 'Handed over' : 'Completed';
    case 'REMOVED':
      return 'Removed';
  }
}

export const REQUEST_STATUSES = ['QUEUED', 'OFFERED', 'APPROVED', 'COMPLETED', 'DECLINED', 'EXPIRED', 'CANCELLED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  QUEUED: 'In queue',
  OFFERED: 'Your turn (24h)',
  APPROVED: 'Approved',
  COMPLETED: 'Completed',
  DECLINED: 'Passed',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
};

export const EXCHANGE_STATUSES = ['AWAITING_HANDOVER', 'ON_LOAN', 'COMPLETED', 'CANCELLED', 'DISPUTED'] as const;
export type ExchangeStatus = (typeof EXCHANGE_STATUSES)[number];
export const EXCHANGE_STATUS_LABELS: Record<ExchangeStatus, string> = {
  AWAITING_HANDOVER: 'Awaiting handover',
  ON_LOAN: 'On loan',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Under review',
};

export const PAYMENT_STATUSES = ['INITIATED', 'PAID', 'FAILED', 'CANCELLED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const WANTED_TYPES = ['ANY', 'FREE', 'PAID', 'BORROW'] as const;
export type WantedType = (typeof WANTED_TYPES)[number];
export const WANTED_STATUSES = ['ACTIVE', 'FULFILLED', 'EXPIRED', 'REMOVED'] as const;
export type WantedStatus = (typeof WANTED_STATUSES)[number];

export const REPORT_TARGETS = ['LISTING', 'WANTED_POST', 'COMMENT', 'USER', 'EXCHANGE', 'CONVERSATION'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const REPORT_REASONS = ['SPAM', 'SCAM', 'PROHIBITED_ITEM', 'ABUSE', 'NO_SHOW', 'NOT_AS_DESCRIBED', 'OTHER'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  SPAM: 'Spam',
  SCAM: 'Scam or fraud',
  PROHIBITED_ITEM: 'Prohibited item',
  ABUSE: 'Abusive behaviour',
  NO_SHOW: 'Did not show up / no handover',
  NOT_AS_DESCRIBED: 'Not as described',
  OTHER: 'Other',
};
export const REPORT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/* ------------------------------------------------------------------ */
/* Business constants                                                  */
/* ------------------------------------------------------------------ */

export const OFFER_WINDOW_HOURS = 24;
export const HANDOVER_AUTO_COMPLETE_DAYS = 3;
export const WANTED_INACTIVITY_DAYS = 30;
export const CHAT_RETENTION_DAYS = 30;
export const MAX_LISTING_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_BORROW_DAYS = 60;
export const MAX_PRICE_BDT = 500000;

/* ------------------------------------------------------------------ */
/* Request schemas                                                     */
/* ------------------------------------------------------------------ */

const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/[0-9]/, 'Include a number');

export const signUpSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email: z.email('Enter a valid email').transform((v) => v.toLowerCase().trim()),
  password,
  area: z.enum(AREAS),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.email('Enter a valid email').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, 'Enter your password'),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email('Enter a valid email').transform((v) => v.toLowerCase().trim()),
});
export const resetPasswordSchema = z.object({ token: z.string().min(10), password });
export const verifyEmailSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') });
/** `currentPassword` may be left out only by members who signed up with Google and never set a password. */
export const changePasswordSchema = z
  .object({ currentPassword: z.string().optional(), newPassword: password })
  .refine((v) => v.currentPassword !== v.newPassword, { path: ['newPassword'], message: 'Choose a password different from your current one' });
/** Members with a password confirm with it; Google-only members type DELETE. */
export const deleteAccountSchema = z.object({ password: z.string().optional(), confirm: z.string().optional() });
export const googleCompleteSchema = z.object({ area: z.enum(AREAS) });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  area: z.enum(AREAS).optional(),
  bio: z.string().trim().max(500).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?88)?01[3-9]\d{8}$/, 'Enter a Bangladeshi mobile number')
    .or(z.literal(''))
    .optional(),
  avatarUrl: z.string().max(500).optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const listingBaseSchema = z.object({
  type: z.enum(LISTING_TYPES),
  title: z.string().trim().min(3, 'Title is too short').max(100),
  description: z.string().trim().min(10, 'Describe the item (10+ characters)').max(2000),
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  area: z.enum(AREAS),
  price: z.coerce.number().int().min(1).max(MAX_PRICE_BDT).nullish(),
  maxBorrowDays: z.coerce.number().int().min(1).max(MAX_BORROW_DAYS).nullish(),
  returnTerms: z.string().trim().max(500).nullish(),
  imageUrls: z.array(z.string().min(1).max(500)).min(1, 'Add at least one photo').max(MAX_LISTING_IMAGES),
});

export const createListingSchema = listingBaseSchema.superRefine((v, ctx) => {
  if (v.type === 'PAID' && !v.price) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Paid items need a price' });
  if (v.type === 'BORROW' && !v.maxBorrowDays)
    ctx.addIssue({ code: 'custom', path: ['maxBorrowDays'], message: 'Set the maximum borrowing period' });
});
export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = listingBaseSchema.omit({ type: true }).partial();
export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const listingQuerySchema = z.object({
  type: z.enum(LISTING_TYPES).optional(),
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  area: z.enum(AREAS).optional(),
  condition: z.enum(CONDITIONS).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});
export type ListingQuery = z.infer<typeof listingQuerySchema>;

export const createRequestSchema = z.object({
  listingId: z.string().min(1),
  message: z.string().trim().max(500).optional(),
  borrowDays: z.coerce.number().int().min(1).max(MAX_BORROW_DAYS).optional(),
});

export const setPriceSchema = z.object({ price: z.coerce.number().int().min(1).max(MAX_PRICE_BDT) });

export const createWantedSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(2000),
  category: z.enum(CATEGORIES),
  area: z.enum(AREAS),
  desiredType: z.enum(WANTED_TYPES).default('ANY'),
});
export type CreateWantedInput = z.infer<typeof createWantedSchema>;
export const updateWantedSchema = createWantedSchema.partial();

export const wantedQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  area: z.enum(AREAS).optional(),
  desiredType: z.enum(WANTED_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

export const createCommentSchema = z.object({ body: z.string().trim().min(1).max(1000) });

export const startConversationSchema = z
  .object({
    listingId: z.string().optional(),
    wantedPostId: z.string().optional(),
    otherUserId: z.string().optional(),
  })
  .refine((v) => v.listingId || v.wantedPostId || v.otherUserId, 'A chat starts from an item, a wanted post or a member');

export const sendMessageSchema = z
  .object({
    body: z.string().trim().max(2000).default(''),
    offeredListingId: z.string().optional(),
  })
  .refine((v) => v.body.length > 0 || v.offeredListingId, 'Message is empty');

export const createReviewSchema = z.object({
  exchangeId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
});

export const resolveReportSchema = z.object({
  status: z.enum(['IN_REVIEW', 'RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().max(1000).optional(),
});

export const moderationSchema = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(500) });

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

/* ------------------------------------------------------------------ */
/* Shared response shapes                                              */
/* ------------------------------------------------------------------ */

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  issues?: { path: string; message: string }[];
  requestId?: string;
}
