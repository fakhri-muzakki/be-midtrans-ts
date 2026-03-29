import type { TransactionStatus } from '../generated/prisma/enums';

export const VALID_STATUSES: TransactionStatus[] = [
  'PENDING',
  'PAID',
  'FAILED',
  'EXPIRED',
  'CANCELED',
];

export const isValidTransactionStatus = (
  value: unknown
): value is TransactionStatus => {
  return (
    typeof value === 'string' &&
    VALID_STATUSES.includes(value as TransactionStatus)
  );
};
