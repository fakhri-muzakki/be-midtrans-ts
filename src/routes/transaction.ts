import { Router } from 'express';
import {
  createTransaction,
  getTransactionById,
  getTransactions,
  trxNotif,
  updateTransactionStatus,
} from '../controllers/transaction';

const router = Router();

router.post('/', createTransaction);
router.get('/:transaction_id', getTransactionById);

router.get('/', getTransactions);
router.put('/:transaction_id', updateTransactionStatus);

router.post('/transactions/notification', trxNotif);

export default router;
