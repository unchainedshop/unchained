import type { Modules } from '../modules.ts';
import { migrateUserDataService } from './migrateUserData.ts';
import { requestLoginCodeService } from './requestLoginCode.ts';
import { sendLoginCodeService } from './sendLoginCode.ts';
import { createUserService } from './createUser.ts';
import { sendResetPasswordEmailService } from './sendResetPasswordEmail.ts';
import { sendVerificationEmailService } from './sendVerificationEmail.ts';
import { loginWithLoginCodeService } from './loginWithLoginCode.ts';
import { updateUserAvatarAfterUploadService } from './updateUserAvatarAfterUpload.ts';
import { linkFileService } from './linkFileService.ts';
import { createSignedURLService } from './createSignedURL.ts';
import { uploadFileFromURLService } from './uploadFileFromURL.ts';
import { uploadFileFromStreamService } from './uploadFileFromStream.ts';
import { removeFilesService } from './removeFiles.ts';
import { createDownloadStreamService } from './createDownloadStream.ts';
import { migrateBookmarksService } from './migrateBookmarks.ts';
import { migrateOrderCartsService } from './migrateOrderCart.ts';
import { nextUserCartService } from './nextUserCart.ts';
import { removeProductService } from './removeProduct.ts';
import { updateProductService } from './updateProduct.ts';
import { initCartProvidersService } from './initCartProviders.ts';
import { updateCalculationService } from './updateCalculation.ts';
import { supportedDeliveryProvidersService } from './supportedDeliveryProviders.ts';
import { deleteUserService } from './deleteUser.ts';
import { deleteCartService } from './deleteCart.ts';
import { supportedPaymentProvidersService } from './supportedPaymentProviders.ts';
import { supportedWarehousingProvidersService } from './supportedWarehousingProviders.ts';
import { createEnrollmentFromCheckoutService } from './createEnrollmentFromCheckout.ts';
import { searchAssortmentsService } from './searchAssortments.ts';
import { searchProductsService } from './searchProducts.ts';
import { calculateDiscountTotalService } from './calculateDiscountTotal.ts';
import { registerPaymentCredentialsService } from './registerPaymentCredentials.ts';
import { processOrderUnderLockService } from './processOrder.ts';
import { processEnrollmentService } from './processEnrollment.ts';
import { checkoutOrderService } from './checkoutOrder.ts';
import { checkoutOrReleaseService } from './checkoutOrRelease.ts';
import { confirmOrderService } from './confirmOrder.ts';
import { rejectOrderService } from './rejectOrder.ts';
import { payOrderService } from './payOrder.ts';
import { deliverOrderService } from './deliverOrder.ts';
import { discountedEntitiesService } from './discountedEntities.ts';
import { createManualOrderDiscountService } from './createManualOrderDiscount.ts';
import { initializeEnrollmentService } from './initializeEnrollment.ts';
import { suspendEnrollmentService } from './suspendEnrollment.ts';
import { updateEnrollmentPlanService } from './updateEnrollmentPlan.ts';
import { activateEnrollmentService } from './activateEnrollment.ts';
import { terminateEnrollmentService } from './terminateEnrollment.ts';
import { invalidateFilterCacheService } from './invalidateFilterCache.ts';
import { warmFilterCacheService } from './warmFilterCache.ts';
import { fulfillQuotationService } from './fulfillQuotation.ts';
import { processQuotationService } from './processQuotation.ts';
import { proposeQuotationService } from './proposeQuotation.ts';
import { rejectQuotationService } from './rejectQuotation.ts';
import { verifyQuotationService } from './verifyQuotation.ts';
import { loadFiltersService } from './loadFilters.ts';
import { loadFilterOptionsService } from './loadFilterOptions.ts';
import { removeFilterService } from './removeFilter.ts';
import { createFilterService } from './createFilter.ts';
import { updateFilterService } from './updateFilter.ts';
import { createFilterOptionService } from './createFilterOption.ts';
import { removeFilterOptionService } from './removeFilterOption.ts';
import { removeCartDiscountService } from './removeCartDiscount.ts';
import { addMultipleCartProductsService } from './addMultipleCartProducts.ts';
import { addCartQuotationService } from './addCartQuotation.ts';
import { updateCartItemService } from './updateCartItem.ts';
import { selectDeliveryProviderService } from './selectDeliveryProvider.ts';
import { selectPaymentProviderService } from './selectPaymentProvider.ts';
import { reserveOrderTokensService } from './reserveOrderTokens.ts';
import { ercMetadataService } from './ercMetadata.ts';
import { simulateProductPricingService } from './simulateProductPricing.ts';
import { simulateProductDispatchingService } from './simulateProductDispatching.ts';
import { simulateProductInventoryService } from './simulateProductInventory.ts';
import { simulateDeliveryPricingService } from './simulateDeliveryPricing.ts';
import { simulatePaymentPricingService } from './simulatePaymentPricing.ts';
import { findOrInitCartService } from './findOrInitCart.ts';
import { addMessageService } from './addMessage.ts';
import { generateOrderFromEnrollmentService } from './generateOrderFromEnrollment.ts';
import { resolveOrderItemDispatchesService } from './resolveOrderItemDispatches.ts';
import { findProductSiblingsService } from './findProductSiblings.ts';
import { simulateConfigurablePriceRangeService } from './simulateConfigurablePriceRange.ts';
import { createFileDownloadURLService } from './createFileDownloadURL.ts';
import { exportTokenService } from './exportToken.ts';
import { resolveTokenStatusService } from './resolveTokenStatus.ts';
import { transferTokenService } from './transferToken.ts';
import { isTokenInvalidateableService } from './isTokenInvalidateable.ts';
import { reconcileTokenReservationsService } from './reconcileTokenReservations.ts';
import { bulkRemoveProductsService } from './bulkRemoveProducts.ts';
import { bulkRemoveFiltersService } from './bulkRemoveFilters.ts';
import { bulkDeleteUsersService } from './bulkDeleteUsers.ts';
import { bulkSetFilterActiveService } from './bulkSetFilterActive.ts';
import { bulkAssignProductsToAssortmentService } from './bulkAssignProductsToAssortment.ts';
import { resolveMediaFilesService } from './resolveMediaFiles.ts';

// Auto-Inject Unchained API as last parameter
// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Proxy

function bindMethodsToModules(modules: Modules) {
  return {
    get(target, prop, receiver) {
      const value = target[prop];
      if (value instanceof Function) {
        return value.bind(modules);
      } else if (value instanceof Object) {
        return new Proxy(value, bindMethodsToModules(modules));
      }
      return Reflect.get(target, prop, receiver);
    },
  };
}

export type ServiceInterface = (this: Modules, ...args: any[]) => Promise<any> | any;

export type Bound<T extends ServiceInterface> = OmitThisParameter<T>;

export type CustomServices = Record<string, ServiceInterface | Record<string, ServiceInterface>>;

export default function initServices(modules: Modules, customServices: CustomServices = {}) {
  const services = {
    bookmarks: {
      migrateBookmarks: migrateBookmarksService as Bound<typeof migrateBookmarksService>,
    },
    files: {
      linkFile: linkFileService as Bound<typeof linkFileService>,
      createSignedURL: createSignedURLService as Bound<typeof createSignedURLService>,
      uploadFileFromURL: uploadFileFromURLService as Bound<typeof uploadFileFromURLService>,
      uploadFileFromStream: uploadFileFromStreamService as Bound<typeof uploadFileFromStreamService>,
      removeFiles: removeFilesService as Bound<typeof removeFilesService>,
      createDownloadStream: createDownloadStreamService as Bound<typeof createDownloadStreamService>,
      createFileDownloadURL: createFileDownloadURLService as Bound<typeof createFileDownloadURLService>,
      resolveMediaFiles: resolveMediaFilesService as Bound<typeof resolveMediaFilesService>,
    },
    orders: {
      registerPaymentCredentials: registerPaymentCredentialsService as Bound<
        typeof registerPaymentCredentialsService
      >,
      calculateDiscountTotal: calculateDiscountTotalService as Bound<
        typeof calculateDiscountTotalService
      >,
      migrateOrderCarts: migrateOrderCartsService as Bound<typeof migrateOrderCartsService>,
      deleteCart: deleteCartService as Bound<typeof deleteCartService>,
      nextUserCart: nextUserCartService as Bound<typeof nextUserCartService>,
      findOrInitCart: findOrInitCartService as Bound<typeof findOrInitCartService>,
      initCartProviders: initCartProvidersService as Bound<typeof initCartProvidersService>,
      updateCalculation: updateCalculationService as Bound<typeof updateCalculationService>,
      supportedDeliveryProviders: supportedDeliveryProvidersService as Bound<
        typeof supportedDeliveryProvidersService
      >,
      supportedPaymentProviders: supportedPaymentProvidersService as Bound<
        typeof supportedPaymentProvidersService
      >,
      supportedWarehousingProviders: supportedWarehousingProvidersService as Bound<
        typeof supportedWarehousingProvidersService
      >,
      processOrder: processOrderUnderLockService as Bound<typeof processOrderUnderLockService>,
      checkoutOrder: checkoutOrderService as Bound<typeof checkoutOrderService>,
      checkoutOrRelease: checkoutOrReleaseService as Bound<typeof checkoutOrReleaseService>,
      confirmOrder: confirmOrderService as Bound<typeof confirmOrderService>,
      rejectOrder: rejectOrderService as Bound<typeof rejectOrderService>,
      payOrder: payOrderService as Bound<typeof payOrderService>,
      deliverOrder: deliverOrderService as Bound<typeof deliverOrderService>,
      discountedEntities: discountedEntitiesService as Bound<typeof discountedEntitiesService>,
      createManualOrderDiscount: createManualOrderDiscountService as Bound<
        typeof createManualOrderDiscountService
      >,
      resolveOrderItemDispatches: resolveOrderItemDispatchesService as Bound<
        typeof resolveOrderItemDispatchesService
      >,
      removeCartDiscount: removeCartDiscountService as Bound<typeof removeCartDiscountService>,
      addMultipleCartProducts: addMultipleCartProductsService as Bound<
        typeof addMultipleCartProductsService
      >,
      addCartQuotation: addCartQuotationService as Bound<typeof addCartQuotationService>,
      updateCartItem: updateCartItemService as Bound<typeof updateCartItemService>,
      selectDeliveryProvider: selectDeliveryProviderService as Bound<
        typeof selectDeliveryProviderService
      >,
      selectPaymentProvider: selectPaymentProviderService as Bound<typeof selectPaymentProviderService>,
      reserveOrderTokens: reserveOrderTokensService as Bound<typeof reserveOrderTokensService>,
    },
    products: {
      simulateProductPricing: simulateProductPricingService as Bound<
        typeof simulateProductPricingService
      >,
      simulateProductDispatching: simulateProductDispatchingService as Bound<
        typeof simulateProductDispatchingService
      >,
      simulateProductInventory: simulateProductInventoryService as Bound<
        typeof simulateProductInventoryService
      >,
      removeProduct: removeProductService as Bound<typeof removeProductService>,
      updateProduct: updateProductService as Bound<typeof updateProductService>,
      bulkRemoveProducts: bulkRemoveProductsService as Bound<typeof bulkRemoveProductsService>,
      findProductSiblings: findProductSiblingsService as Bound<typeof findProductSiblingsService>,
      simulateConfigurablePriceRange: simulateConfigurablePriceRangeService as Bound<
        typeof simulateConfigurablePriceRangeService
      >,
    },
    assortments: {
      bulkAssignProductsToAssortment: bulkAssignProductsToAssortmentService as Bound<
        typeof bulkAssignProductsToAssortmentService
      >,
    },
    users: {
      migrateUserData: migrateUserDataService as Bound<typeof migrateUserDataService>,
      updateUserAvatarAfterUpload: updateUserAvatarAfterUploadService as Bound<
        typeof updateUserAvatarAfterUploadService
      >,
      deleteUser: deleteUserService as Bound<typeof deleteUserService>,
      bulkDeleteUsers: bulkDeleteUsersService as Bound<typeof bulkDeleteUsersService>,
      requestLoginCode: requestLoginCodeService as Bound<typeof requestLoginCodeService>,
      sendLoginCode: sendLoginCodeService as Bound<typeof sendLoginCodeService>,
      createUser: createUserService as Bound<typeof createUserService>,
      sendResetPasswordEmail: sendResetPasswordEmailService as Bound<
        typeof sendResetPasswordEmailService
      >,
      sendVerificationEmail: sendVerificationEmailService as Bound<typeof sendVerificationEmailService>,
      loginWithLoginCode: loginWithLoginCodeService as Bound<typeof loginWithLoginCodeService>,
    },
    enrollments: {
      createEnrollmentFromCheckout: createEnrollmentFromCheckoutService as Bound<
        typeof createEnrollmentFromCheckoutService
      >,
      generateOrderFromEnrollment: generateOrderFromEnrollmentService as Bound<
        typeof generateOrderFromEnrollmentService
      >,
      processEnrollment: processEnrollmentService as Bound<typeof processEnrollmentService>,
      initializeEnrollment: initializeEnrollmentService as Bound<typeof initializeEnrollmentService>,
      activateEnrollment: activateEnrollmentService as Bound<typeof activateEnrollmentService>,
      terminateEnrollment: terminateEnrollmentService as Bound<typeof terminateEnrollmentService>,
      suspendEnrollment: suspendEnrollmentService as Bound<typeof suspendEnrollmentService>,
      updateEnrollmentPlan: updateEnrollmentPlanService as Bound<typeof updateEnrollmentPlanService>,
    },
    quotations: {
      fulfillQuotation: fulfillQuotationService as Bound<typeof fulfillQuotationService>,
      processQuotation: processQuotationService as Bound<typeof processQuotationService>,
      proposeQuotation: proposeQuotationService as Bound<typeof proposeQuotationService>,
      rejectQuotation: rejectQuotationService as Bound<typeof rejectQuotationService>,
      verifyQuotation: verifyQuotationService as Bound<typeof verifyQuotationService>,
    },
    filters: {
      searchAssortments: searchAssortmentsService as Bound<typeof searchAssortmentsService>,
      searchProducts: searchProductsService as Bound<typeof searchProductsService>,
      invalidateFilterCache: invalidateFilterCacheService as Bound<typeof invalidateFilterCacheService>,
      warmFilterCache: warmFilterCacheService as Bound<typeof warmFilterCacheService>,
      loadFilters: loadFiltersService as Bound<typeof loadFiltersService>,
      loadFilterOptions: loadFilterOptionsService as Bound<typeof loadFilterOptionsService>,
      removeFilter: removeFilterService as Bound<typeof removeFilterService>,
      createFilter: createFilterService as Bound<typeof createFilterService>,
      updateFilter: updateFilterService as Bound<typeof updateFilterService>,
      createFilterOption: createFilterOptionService as Bound<typeof createFilterOptionService>,
      removeFilterOption: removeFilterOptionService as Bound<typeof removeFilterOptionService>,
      bulkRemoveFilters: bulkRemoveFiltersService as Bound<typeof bulkRemoveFiltersService>,
      bulkSetFilterActive: bulkSetFilterActiveService as Bound<typeof bulkSetFilterActiveService>,
    },
    warehousing: {
      ercMetadata: ercMetadataService as Bound<typeof ercMetadataService>,
      exportToken: exportTokenService as Bound<typeof exportTokenService>,
      resolveTokenStatus: resolveTokenStatusService as Bound<typeof resolveTokenStatusService>,
      transferToken: transferTokenService as Bound<typeof transferTokenService>,
      isTokenInvalidateable: isTokenInvalidateableService as Bound<typeof isTokenInvalidateableService>,
      reconcileTokenReservations: reconcileTokenReservationsService as Bound<
        typeof reconcileTokenReservationsService
      >,
    },
    worker: {
      addMessage: addMessageService as Bound<typeof addMessageService>,
    },
    delivery: {
      simulateDeliveryPricing: simulateDeliveryPricingService as Bound<
        typeof simulateDeliveryPricingService
      >,
    },
    payment: {
      simulatePaymentPricing: simulatePaymentPricingService as Bound<
        typeof simulatePaymentPricingService
      >,
    },
  };

  // This Proxy Binds all services to the Modules Object
  return new Proxy<typeof services>({ ...services, ...customServices }, bindMethodsToModules(modules));
}

export type Services = ReturnType<typeof initServices>;
