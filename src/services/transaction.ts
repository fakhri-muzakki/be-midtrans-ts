import type { Product, TransactionStatus } from '../generated/prisma/client';
import type { JsonValue } from '../generated/prisma/internal/prismaNamespace';
import prisma from '../libs/prisma';
import type { ProductTransaction } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const getProductsByIds = async ({
  products,
}: {
  products: ProductTransaction[];
}) => {
  return prisma.product.findMany({
    where: {
      id: {
        in: products.map((product) => product.id),
      },
    },
  });
};

interface CreateTransaction {
  transaction_id: string;
  gross_amount: number;
  customer_name: string;
  customer_email: string;
  snap_token: string | null;
  snap_redirect_url: string | null;
}

export const createTransactionService = async ({
  transaction_id,
  gross_amount,
  customer_name,
  customer_email,
  snap_token = null,
  snap_redirect_url = null,
}: CreateTransaction) => {
  return prisma.transaction.create({
    data: {
      id: transaction_id,
      total: gross_amount,
      status: 'PENDING',
      customerName: customer_name,
      customerEmail: customer_email,
      snapToken: snap_token,
      snapRedirectUrl: snap_redirect_url,
    },
  });
};

type ProductAndQuantity = Product & { quantity: number };

export const createTransactionItems = async ({
  products,
  transaction_id,
}: {
  products: ProductAndQuantity[];
  transaction_id: string;
}) => {
  return prisma.transactionItem.createMany({
    data: products.map((product) => ({
      id: `TRX-ITEM-${uuidv4()}`,
      transactionId: transaction_id,
      productId: product.id,
      productName: product.name,
      price: product.price,
      quantity: product.quantity,
    })),
  });
};

export const getTransactionsService = async (status: TransactionStatus) => {
  let where = {};
  if (status) {
    where = {
      status,
    };
  }

  return prisma.transaction.findMany({
    where,
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              image: true,
            },
          },
        },
      },
    },
  });
};

interface reformTransactionParams {
  transaction: {
    items: ({
      product: {
        id: string;
        name: string;
        price: number;
        image: string | null;
      };
    } & {
      id: string;
      price: number;
      createdAt: Date;
      updatedAt: Date;
      transactionId: string;
      productId: string;
      productName: string;
      quantity: number;
    })[];
  } & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    total: number;
    status: TransactionStatus;
    customerName: string;
    customerEmail: string;
    snapToken: string | null;
    snapRedirectUrl: string | null;
    paymentMethod: string | null;
    midtransResponse: JsonValue | null;
  };
}
export const reformTransaction = async ({
  transaction,
}: reformTransactionParams) => {
  return {
    id: transaction.id,
    total: transaction.total,
    status: transaction.status,
    customer_name: transaction.customerName,
    customer_email: transaction.customerEmail,
    snap_token: transaction.snapToken,
    snap_redirect_url: transaction.snapRedirectUrl,
    payment_method: transaction.paymentMethod,
    products: transaction.items.map((transactionItem) => ({
      id: transactionItem.productId,
      name: transactionItem.productName,
      price: transactionItem.price,
      quantity: transactionItem.quantity,
      //   image: transactionItem.products.image,
    })),
  };
};

export const getTransactionByIdService = async (transaction_id: string) => {
  return prisma.transaction.findUnique({
    where: {
      id: transaction_id,
    },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              image: true,
            },
          },
        },
      },
    },
  });
};

export const updateTransactionStatusService = async (
  transaction_id: string,
  status: TransactionStatus,
  payment_method: string | null = null
) => {
  return prisma.transaction.update({
    where: {
      id: transaction_id,
    },
    data: {
      status,
      paymentMethod: payment_method,
    },
  });
};
