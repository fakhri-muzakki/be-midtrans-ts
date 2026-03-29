import { type Request, type Response, type NextFunction } from 'express';
import type { ProductTransaction, ProductWithQuantity } from '../types';
import {
  createTransactionItems,
  createTransactionService,
  getProductsByIds,
  getTransactionByIdService,
  getTransactionsService,
  reformTransaction,
  updateTransactionStatusService,
} from '../services/transaction';
import { v4 as uuidv4 } from 'uuid';
import { isValidTransactionStatus, VALID_STATUSES } from '../utils/guards';
import crypto from 'crypto';

interface CreateTransactionBody {
  products: ProductTransaction[];
  customer_name: string;
  customer_email: string;
}

export const createTransaction = async (
  req: Request<object, object, CreateTransactionBody>,
  res: Response,
  next: NextFunction
) => {
  const { products, customer_name, customer_email } = req.body;

  try {
    const productsFromDB = await getProductsByIds({ products });

    if (productsFromDB.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Products not found',
      });
    }

    const productsWithQuantity: ProductWithQuantity[] = productsFromDB.map(
      (product) => {
        const productFromRequest = products.find((p) => p.id === product.id);
        if (!productFromRequest) {
          throw new Error(`Product ${product.id} not found in request`);
        }

        return { ...product, quantity: Number(productFromRequest.quantity) };
      }
    );

    const gross_amount = productsWithQuantity.reduce(
      (acc, p) => acc + p.quantity * p.price,
      0
    );

    const transaction_id = `TRX-${uuidv4()}`;

    const authString = btoa(`${process.env.MIDTRANS_SERVER_KEY}:`);

    const frontendUrl = process.env.FRONT_END_URL;
    const payload = {
      transaction_details: {
        order_id: transaction_id,
        gross_amount,
      },
      item_details: productsWithQuantity.map((product) => ({
        id: product.id,
        price: product.price,
        quantity: product.quantity,
        name: product.name,
      })),
      customer_details: {
        first_name: customer_name,
        email: customer_email,
      },
      callbacks: {
        finish: `${frontendUrl}/order-status?transaction_id=${transaction_id}`,
        error: `${frontendUrl}/order-status?transaction_id=${transaction_id}`,
        pending: `${frontendUrl}/order-status?transaction_id=${transaction_id}`,
      },
    };
    console.log('======================================== masuk payload');
    console.log(payload);

    const response = await fetch(
      `${process.env.MIDTRANS_APP_URL}/snap/v1/transactions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Basic ${authString}`,
        },
        body: JSON.stringify(payload),
      }
    );

    interface MidtransResponse {
      token: string;
      redirect_url: string;
    }

    const data = (await response.json()) as MidtransResponse;

    if (response.status !== 201) {
      return res.status(500).json({
        status: 'error',
        message: 'Failed to create transaction',
      });
    }

    await createTransactionService({
      transaction_id,
      gross_amount,
      customer_name,
      customer_email,
      snap_token: data.token,
      snap_redirect_url: data.redirect_url,
    });

    await createTransactionItems({
      products: productsWithQuantity,
      transaction_id,
    });

    return res.json({
      status: 'success',
      data: {
        id: transaction_id,
        status: 'PENDING',
        customer_name,
        customer_email,
        products: productsFromDB,
        snap_token: data.token,
        snap_redirect_url: data.redirect_url,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { status } = req.query;
    if (!isValidTransactionStatus(status)) {
      return res.status(400).json({
        status: 'error',
        message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`,
      });
    }

    const transactions = await getTransactionsService(status);

    res.json({
      status: 'success',
      data: transactions.map((transaction) =>
        reformTransaction({ transaction })
      ),
    });
  } catch (error) {
    next(error);
  }
};

export const getTransactionById = async (
  req: Request<{ transaction_id: string }>,
  res: Response,
  next: NextFunction
) => {
  try {
    const { transaction_id } = req.params;
    const transaction = await getTransactionByIdService(transaction_id);

    if (!transaction) {
      return res.status(404).json({
        status: 'error',
        message: 'Transaction not found',
      });
    }
    const data = await reformTransaction({ transaction });

    res.json({
      status: 'success',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTransactionStatus = async (
  req: Request<{ transaction_id: string }>,
  res: Response,
  next: NextFunction
) => {
  try {
    const { transaction_id } = req.params;
    const { status } = req.body;

    // if (!isValidTransactionStatus(status)) {
    //   return res.status(400).json({
    //     status: 'error',
    //     message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`,
    //   });
    // }

    const transaction = await updateTransactionStatusService(
      transaction_id,
      status
    );

    res.json({
      status: 'success',
      data: transaction,
    });
  } catch (error) {
    next(error);
  }
};

interface TrxNotifBody {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  fraud_status: string;
  payment_type: string;
}

const updateStatusBasedOnMidtransResponse = async (
  transaction_id: string,
  data: TrxNotifBody
) => {
  const hash = crypto
    .createHash('sha512')
    .update(
      `${transaction_id}${data.status_code}${data.gross_amount}${process.env.MIDTRANS_SERVER_KEY}`
    )
    .digest('hex');
  if (data.signature_key !== hash) {
    return {
      status: 'error',
      message: 'Invalid Signature key',
    };
  }

  let responseData = null;
  let transactionStatus = data.transaction_status;
  let fraudStatus = data.fraud_status;

  if (transactionStatus == 'capture') {
    if (fraudStatus == 'accept') {
      const transaction = await updateTransactionStatusService(
        transaction_id,
        'PAID',
        data.payment_type
      );
      responseData = transaction;
    }
  } else if (transactionStatus == 'settlement') {
    const transaction = await updateTransactionStatusService(
      transaction_id,
      'PAID',
      data.payment_type
    );
    responseData = transaction;
  } else if (
    transactionStatus == 'cancel' ||
    transactionStatus == 'deny' ||
    transactionStatus == 'expire'
  ) {
    const transaction = await updateTransactionStatusService(
      transaction_id,
      'CANCELED'
    );
    responseData = transaction;
  } else if (transactionStatus == 'pending') {
    const transaction = await updateTransactionStatusService(
      transaction_id,
      'PENDING'
    );
    responseData = transaction;
  }

  return {
    status: 'success',
    data: responseData,
  };
};

export const trxNotif = async (
  req: Request<object, object, TrxNotifBody>,
  res: Response,
  next: NextFunction
) => {
  const data = req.body;

  getTransactionByIdService(data.order_id).then((transaction) => {
    if (transaction) {
      updateStatusBasedOnMidtransResponse(transaction.id, data).then(
        (result) => {
          console.log('result', result);
        }
      );
    }
  });
};
