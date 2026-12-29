import type { Context } from '../context.ts';
import type { User } from '@unchainedshop/core-users';

export const loggedIn = (role: any, actions: Record<string, string>) => {
  const isMyself = (user: User, params: { userId?: string } = {}, ownUser: { userId?: string } = {}) => {
    // user wants to access a field of a user
    if (user && !params.userId) {
      return user._id === ownUser.userId;
    }
    if (params.userId) {
      // user wants to access a user object by userId
      return params.userId === ownUser.userId;
    }

    // user wants to access himself
    return true;
  };
  const canUpdateAvatar = (_, params: { userId?: string } = {}, context: Context) => {
    const isVerified = context?.user?.emails.some(({ verified }) => verified);
    if (!isVerified) return false;
    if (params?.userId) {
      return params?.userId === context?.userId;
    }
    return true;
  };

  const isOwnedEmailAddress = (obj: any, params: { email?: string }, { user }: Context) => {
    return user?.emails?.some(
      (emailRecord) => emailRecord.address?.toLowerCase() === params.email?.toLowerCase(),
    );
  };

  const isOwnedOrder = async (obj: any, params: { orderId: string }, { modules, userId }: Context) => {
    const order = await modules.orders.findOrder(
      { orderId: params.orderId },
      {
        projection: {
          userId: 1,
        },
      },
    );
    if (!order) return true;
    return order.userId === userId;
  };

  const isOwnedOrderOrCart = async (obj: any, params: { orderId?: string }, context: Context) => {
    if (params.orderId) {
      return isOwnedOrder(null, { orderId: params.orderId }, context);
    }
    return true;
  };

  const isOwnedEnrollment = async (
    obj: any,
    params: { enrollmentId: string },
    { modules, userId }: Context,
  ) => {
    const enrollment = await modules.enrollments.findEnrollment(
      { enrollmentId: params.enrollmentId },
      {
        projection: {
          userId: 1,
        },
      },
    );
    if (!enrollment) return true;
    return enrollment.userId === userId;
  };

  const isOwnedOrderPayment = async (obj: any, params: { orderPaymentId: string }, context: Context) => {
    const payment = await context.modules.orders.payments.findOrderPayment(
      { orderPaymentId: params.orderPaymentId },
      {
        projection: {
          orderId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!payment) return true;
    const orderId = payment?.orderId;
    return isOwnedOrder(null, { orderId }, context);
  };

  const isOwnedOrderDelivery = async (
    obj: any,
    params: { orderDeliveryId: string },
    context: Context,
  ) => {
    const delivery = await context.modules.orders.deliveries.findDelivery(
      { orderDeliveryId: params.orderDeliveryId },
      {
        projection: {
          orderId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!delivery) return true;
    const orderId = delivery && delivery.orderId;
    return isOwnedOrder(null, { orderId }, context);
  };

  const isOwnedOrderItem = async (obj: any, params: { itemId: string }, context: Context) => {
    const item = await context.modules.orders.positions.findOrderPosition(
      { itemId: params.itemId },
      {
        projection: {
          orderId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!item) return true;
    const orderId = item && item.orderId;
    return isOwnedOrder(null, { orderId }, context);
  };

  const isOwnedOrderDiscount = async (obj: any, params: { discountId: string }, context: Context) => {
    const discount = await context.modules.orders.discounts.findOrderDiscount(
      { discountId: params.discountId },
      {
        projection: {
          orderId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!discount) return true;
    const orderId = discount && discount.orderId;
    return isOwnedOrder(null, { orderId }, context);
  };

  const isOwnedProductReview = async (
    obj: any,
    params: { productReviewId: string },
    context: Context,
  ) => {
    const { productReviewId } = params;
    const { modules, userId } = context;
    const review = await modules.products.reviews.findProductReview({
      productReviewId,
    });
    if (!review) return true;
    return review.authorId === userId;
  };

  const isOwnedQuotation = async (
    obj: any,
    { quotationId }: { quotationId: string },
    { modules, userId }: Context,
  ) => {
    const quotation = await modules.quotations.findQuotation(
      { quotationId },
      {
        projection: {
          userId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!quotation) return true;
    return quotation.userId === userId;
  };

  const isOwnedBookmark = async (
    obj: any,
    { bookmarkId }: { bookmarkId: string },
    { userId, modules }: Context,
  ) => {
    const bookmark = await modules.bookmarks.findBookmarkById(bookmarkId);
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!bookmark) return true;
    return bookmark.userId === userId;
  };

  // createBookmark targets a userId (there is no bookmark entity yet): a user may only
  // create a bookmark for themselves. Admins bypass via the admin role.
  const isOwnBookmarkUser = (
    obj: any,
    { userId: bookmarkUserId }: { userId?: string },
    { userId }: Context,
  ) => {
    return !bookmarkUserId || bookmarkUserId === userId;
  };

  // addCartQuotation mutates the caller's cart with another entity (a quotation), so it
  // must enforce ownership of BOTH the cart (when an orderId is supplied) and the
  // quotation it consumes.
  const isOwnedCartAndQuotation = async (
    obj: any,
    params: { orderId?: string; quotationId: string },
    context: Context,
  ) => {
    if (!(await isOwnedOrderOrCart(obj, params, context))) return false;
    return isOwnedQuotation(obj, params, context);
  };

  const isOwnedPaymentCredential = async (
    obj: any,
    { paymentCredentialsId }: { paymentCredentialsId: string },
    { modules, userId }: Context,
  ) => {
    const credentials = await modules.payment.paymentCredentials.findPaymentCredential(
      {
        paymentCredentialsId,
      },
      {
        projection: {
          userId: 1,
        },
      },
    );
    // return true if db entity not found in order
    // to let the resolver throw a good exception
    if (!credentials) return true;
    return credentials.userId === userId;
  };

  const isTokenHolder = async (_, { tokenId }: { tokenId: string }, { modules, userId }: Context) => {
    const token = await modules.warehousing.findToken({ tokenId });
    return !token || token.userId === userId;
  };

  // confirmMediaUpload takes a file id from the client and rewrites that file's type and
  // size, so it has to be a ticket the caller prepared themselves. Admins bypass via the
  // admin role, which is what the product and assortment media flows rely on.
  const isOwnedFileUploadTicket = async (
    obj: any,
    { mediaUploadTicketId }: { mediaUploadTicketId?: string },
    { modules, userId }: Context,
  ) => {
    if (!mediaUploadTicketId) return false;
    const file = await modules.files.findFile({ fileId: mediaUploadTicketId });
    // return true if db entity not found to let the resolver throw a good exception
    if (!file) return true;
    return !!userId && file.meta?.userId === userId;
  };

  const isFileAccessible = async (file, _, context) => {
    const user = context?.user;

    // Non private files or no files always resolve to true
    if (!file?.meta?.isPrivate) return true;

    // If private file, only return true if owned
    if (file?.meta?.userId === user?._id) return true;

    return false;
  };

  role.allow(actions.viewUser, isMyself);
  role.allow(actions.viewUserRoles, isMyself);
  role.allow(actions.viewUserOrders, isMyself);
  role.allow(actions.viewUserQuotations, isMyself);
  role.allow(actions.viewUserEnrollments, isMyself);
  role.allow(actions.viewUserPrivateInfos, isMyself);
  role.allow(actions.viewUserContactInfos, isMyself);
  role.allow(actions.viewUserProductReviews, isMyself);
  role.allow(actions.viewUserTokens, isMyself);
  role.allow(actions.updateUser, isMyself);
  role.allow(actions.removeUser, isMyself);
  role.allow(actions.sendEmail, isOwnedEmailAddress);
  role.allow(actions.viewOrder, isOwnedOrder);
  role.allow(actions.updateOrder, isOwnedOrder);
  role.allow(actions.updateOrderItem, isOwnedOrderItem);
  role.allow(actions.updateOrderDiscount, isOwnedOrderDiscount);
  role.allow(actions.updateOrderDelivery, isOwnedOrderDelivery);
  role.allow(actions.updateOrderPayment, isOwnedOrderPayment);
  role.allow(actions.checkoutCart, isOwnedOrderOrCart);
  role.allow(actions.updateCart, isOwnedOrderOrCart);
  role.allow(actions.addCartQuotation, isOwnedCartAndQuotation);
  role.allow(actions.createCart, () => true);
  role.allow(actions.viewEnrollment, isOwnedEnrollment);
  role.allow(actions.updateEnrollment, isOwnedEnrollment);
  role.allow(actions.createEnrollment, () => true);
  role.allow(actions.reviewProduct, () => true);
  role.allow(actions.updateProductReview, isOwnedProductReview);
  role.allow(actions.requestQuotation, () => true);
  role.allow(actions.answerQuotation, isOwnedQuotation);
  role.allow(actions.viewQuotation, isOwnedQuotation);
  role.allow(actions.manageBookmarks, isOwnedBookmark);
  role.allow(actions.createBookmark, isOwnBookmarkUser);
  role.allow(actions.bookmarkProduct, () => true);
  role.allow(actions.voteProductReview, () => true);
  role.allow(actions.registerPaymentCredentials, () => true);
  role.allow(actions.managePaymentCredentials, isOwnedPaymentCredential);
  role.allow(actions.transferToken, isTokenHolder);
  role.allow(actions.confirmMediaUpload, isOwnedFileUploadTicket);
  role.allow(actions.downloadFile, isFileAccessible);
  role.allow(actions.uploadUserAvatar, canUpdateAvatar);
  role.allow(actions.uploadTempFile, canUpdateAvatar);
  role.allow(actions.changePassword, () => true);
  role.allow(actions.logoutAllSessions, isMyself);
};
