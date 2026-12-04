export const EMAIL_TYPES = ['order_confirmation', 'order_shipped', 'order_cancelled', 'order_refunded', 'admin_new_order', 'admin_payment_issue'] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
