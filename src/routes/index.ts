import { Router } from 'express';
import productRoutes from './product';
import transactionRoutes from './transaction';

const router = Router();

router.use('/transactions', transactionRoutes);
router.use('/products', productRoutes);

export default router;
