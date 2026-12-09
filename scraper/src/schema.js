// The shape of a finished record. Every record is checked against this BEFORE it's stored.
import { z } from 'zod';

const httpsUrl = z.string().url().startsWith('https://');

export const BookSchema = z.object({
  title: z.string().min(1),
  product_url: httpsUrl,
  price_text: z.string().min(1),
  price_gbp: z.number().finite().nonnegative(),
  availability_text: z.string().min(1),
  in_stock: z.boolean(),
  stock_count: z.number().int().nonnegative().nullable(),
  rating_text: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  description: z.string().min(1).nullable(), // optional on the site: null when missing
  source_page: httpsUrl,
  fetched_at: z.string().datetime(),
}).strict();

// -> { ok: true, record } or { ok: false, reason }
export function validateBook(record) {
  const result = BookSchema.safeParse(record);
  if (result.success) return { ok: true, record: result.data };
  const reason = result.error.issues
    .map((i) => `${i.path.join('.') || '(record)'}: ${i.message}`)
    .join('; ');
  return { ok: false, reason };
}
