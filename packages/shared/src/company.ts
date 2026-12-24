/**
 * Seller (company) information — the single source for the legal pages,
 * invoices, e-mails and the footer. Fill in the real values before going live;
 * every placeholder is wrapped in [ ] so it is easy to spot.
 */
export const COMPANY = {
  brand: 'BINDEX',
  legalName: '[ŞİRKET UNVANI A.Ş.]',
  address: '[Açık adres, İlçe / İl]',
  mersisNo: '[MERSİS NO]',
  taxOffice: '[VERGİ DAİRESİ]',
  taxNumber: '[VERGİ NO]',
  kepAddress: '[kep-adresi@hs01.kep.tr]',
  phone: '[0 (212) 000 00 00]',
  email: 'bindex.contact@gmail.com',
  /** Carrier for free returns; the contract must name it. */
  returnCarrier: '[ANLAŞMALI KARGO FİRMASI]',
  siteUrl: 'https://bindextr.com',
  /** Withdrawal (cayma) period in days, Mesafeli Sözleşmeler Yönetmeliği md. 9. */
  withdrawalDays: 14,
} as const;

export type Company = typeof COMPANY;
