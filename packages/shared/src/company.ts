/**
 * Seller (company) information — the single source for the legal pages,
 * invoices, e-mails and the footer. Fill in the real values before going live;
 * every placeholder is wrapped in [ ] so it is easy to spot.
 */
export const COMPANY = {
  brand: 'BINDEX',
  legalName: 'C&B Design',
  /** Sole proprietorship: the owner's name as on the tax certificate. */
  ownerName: '[Vergi levhasındaki ad soyad]',
  address: 'Caddebostan Mah. Ressam Vecihi Bereketoğlu Sk. No: 19/6, Kadıköy / İstanbul',
  taxOffice: 'Göztepe',
  taxNumber: '2030933818',
  phone: '0535 354 86 00',
  email: 'bindex.contact@gmail.com',
  siteUrl: 'https://bindextr.com',
  /** Withdrawal (cayma) period in days, Mesafeli Sözleşmeler Yönetmeliği md. 9. */
  withdrawalDays: 14,
} as const;

export type Company = typeof COMPANY;
