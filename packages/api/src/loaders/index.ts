import type { UnchainedCore } from '@unchainedshop/core';
import assortmentLoader from './assortmentLoader.ts';
import assortmentTextLoader from './assortmentTextLoader.ts';
import assortmentMediaTextLoader from './assortmentMediaTextLoader.ts';
import assortmentMediasLoader from './assortmentMediasLoader.ts';
import assortmentLinksLoader from './assortmentLinksLoader.ts';
import assortmentProductLoader from './assortmentProductLoader.ts';
import assortmentProductsLoader from './assortmentProductsLoader.ts';
import filterLoader from './filterLoader.ts';
import filterTextLoader from './filterTextLoader.ts';
import productLoader from './productLoader.ts';
import productTextLoader from './productTextLoader.ts';
import productMediaTextLoader from './productMediaTextLoader.ts';
import productMediasLoader from './productMediasLoader.ts';
import productProxiesLoader from './productProxiesLoader.ts';
import productVariationByKeyLoader from './productVariationByKeyLoader.ts';
import productVariationTextLoader from './productVariationTextLoader.ts';
import fileLoader from './fileLoader.ts';
import userLoader from './userLoader.ts';
import countryLoader from './countryLoader.ts';
import currencyLoader from './currencyLoader.ts';
import languageLoader from './languageLoader.ts';
import deliveryProviderLoader from './deliveryProviderLoader.ts';
import paymentProviderLoader from './paymentProviderLoader.ts';
import orderLoader from './orderLoader.ts';
import orderPaymentLoader from './orderPaymentLoader.ts';
import orderDeliveryLoader from './orderDeliveryLoader.ts';
import orderPositionsLoader from './orderPositionsLoader.ts';
import orderDiscountsLoader from './orderDiscountsLoader.ts';
import enrollmentByOrderLoader from './enrollmentByOrderLoader.ts';
import cartLoader from './cartLoader.ts';
import quotationLoader from './quotationLoader.ts';
import tokenLoader from './tokenLoader.ts';
import orderPositionTokensLoader from './orderPositionTokensLoader.ts';
import tokenExportStatusLoader from './tokenExportStatusLoader.ts';
import workLoader from './workLoader.ts';

const loaders = (unchainedAPI: UnchainedCore) => {
  return {
    assortmentLoader: assortmentLoader(unchainedAPI),
    assortmentTextLoader: assortmentTextLoader(unchainedAPI),
    assortmentMediaTextLoader: assortmentMediaTextLoader(unchainedAPI),
    assortmentMediasLoader: assortmentMediasLoader(unchainedAPI),
    assortmentLinksLoader: assortmentLinksLoader(unchainedAPI),
    assortmentProductLoader: assortmentProductLoader(unchainedAPI),
    assortmentProductsLoader: assortmentProductsLoader(unchainedAPI),

    filterLoader: filterLoader(unchainedAPI),
    filterTextLoader: filterTextLoader(unchainedAPI),

    productLoader: productLoader(unchainedAPI),
    productTextLoader: productTextLoader(unchainedAPI),
    productMediaTextLoader: productMediaTextLoader(unchainedAPI),
    productMediasLoader: productMediasLoader(unchainedAPI),
    productProxiesLoader: productProxiesLoader(unchainedAPI),
    productVariationByKeyLoader: productVariationByKeyLoader(unchainedAPI),
    productVariationTextLoader: productVariationTextLoader(unchainedAPI),

    fileLoader: fileLoader(unchainedAPI),

    userLoader: userLoader(unchainedAPI),

    countryLoader: countryLoader(unchainedAPI),

    currencyLoader: currencyLoader(unchainedAPI),

    languageLoader: languageLoader(unchainedAPI),

    deliveryProviderLoader: deliveryProviderLoader(unchainedAPI),

    paymentProviderLoader: paymentProviderLoader(unchainedAPI),

    orderLoader: orderLoader(unchainedAPI),
    orderPaymentLoader: orderPaymentLoader(unchainedAPI),
    orderDeliveryLoader: orderDeliveryLoader(unchainedAPI),
    orderPositionsLoader: orderPositionsLoader(unchainedAPI),
    orderDiscountsLoader: orderDiscountsLoader(unchainedAPI),
    enrollmentByOrderLoader: enrollmentByOrderLoader(unchainedAPI),
    cartLoader: cartLoader(unchainedAPI),

    quotationLoader: quotationLoader(unchainedAPI),

    tokenLoader: tokenLoader(unchainedAPI),
    orderPositionTokensLoader: orderPositionTokensLoader(unchainedAPI),
    tokenExportStatusLoader: tokenExportStatusLoader(unchainedAPI),

    workLoader: workLoader(unchainedAPI),
  };
};

export type UnchainedLoaders = Awaited<ReturnType<typeof loaders>>;

export default loaders;
