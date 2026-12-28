import { updateCalculationService } from './updateCalculation.ts';
import type { Modules } from '../modules.ts';
import { WarehousingDirector } from '../directors/index.ts';

export async function migrateOrderCartsService(
  this: Modules,
  {
    fromUserId,
    toUserId,
    shouldMerge,
    countryCode,
  }: {
    fromUserId: string;
    toUserId: string;
    shouldMerge: boolean;
    countryCode: string;
  },
) {
  const fromCart = await this.orders.cart({
    countryCode,
    userId: fromUserId,
  });
  const toCart = await this.orders.cart({
    countryCode,
    userId: toUserId,
  });

  if (!fromCart || fromCart._id === toCart?._id) {
    return toCart;
  }

  if (toCart && shouldMerge) {
    const locks: { release: () => Promise<void> }[] = [];
    try {
      for (const { _id } of [fromCart, toCart])
        locks.push(await this.orders.acquireLock(_id, 'checkout'));
      const sourceCart = await this.orders.findOrder({ orderId: fromCart._id });
      if (!sourceCart || !this.orders.isCart(sourceCart)) return toCart;
      const targetCart = await this.orders.findOrder({ orderId: toCart._id });
      if (targetCart && this.orders.isCart(targetCart)) {
        await this.orders.moveCartPositions({ fromOrderId: fromCart._id, toOrderId: targetCart._id });
        await WarehousingDirector.transferTokenReservations(
          { fromOrderId: fromCart._id, toOrderId: targetCart._id },
          { modules: this },
        );
        if (fromCart.billingAddress && !targetCart.billingAddress) {
          await this.orders.updateBillingAddress(targetCart._id, fromCart.billingAddress);
        }
        if (fromCart.contact && !targetCart.contact) {
          await this.orders.updateContact(targetCart._id, fromCart.contact);
        }
        return await updateCalculationService.bind(this)(targetCart._id);
      }
    } catch (error) {
      if (locks.length === 2 || error.cause !== 'LOCKED') throw error;
      return toCart;
    } finally {
      for (const lock of locks) await lock.release();
    }
  }

  await this.orders.setCartOwner({ orderId: fromCart._id, userId: toUserId });
  return updateCalculationService.bind(this)(fromCart._id);
}
