import prisma from '../libs/prisma';
import { type NextFunction, type Request, type Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const data = await prisma.product.findMany();

    return res.status(200).json({
      success: true,
      message: 'Fetched products successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const createProduct = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const { name, price } = req.body;
  try {
    const id = uuidv4();
    const image = `https://picsum.photos/143/108?random=${id}`;
    const data = await prisma.product.create({
      data: {
        id,
        name,
        price: Number(price),
        image,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Created product successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
};
