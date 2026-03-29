import type { Product } from '../generated/prisma/client';

export interface ProductTransaction {
  id: string;
  quantity: string;
}

export type ProductWithQuantity = Product & {
  quantity: number;
};
