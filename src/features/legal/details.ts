/**
 * The facts only the business owner can supply. Anything still in [square brackets] is highlighted
 * on the pages, which also show a draft notice until every one is filled in.
 */
export const DETAILS = {
  business: 'Quantum Innovative Tech Solutions Ltd',
  registration: 'RC 7171877',
  address: 'No. 11 Ado-Ekiti Close, Garki Area 11, Abuja, Nigeria',
  email: 'info@qit.com.ng',
  updated: '2 January 2027',
  /** How long people have to change their mind about a purchase. */
  refundDays: '7 days',
};

export const isMissing = (value: string) => value.startsWith('[');
export const isDraft = Object.values(DETAILS).some(isMissing);
