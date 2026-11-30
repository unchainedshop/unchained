import type { WarehousingProvider } from './db/WarehousingProvidersCollection.ts';

export type GetProtectedQuantity = (input: {
  productId: string;
  orderId?: string;
}) => number | Promise<number>;

export type FilterProviders<Product = unknown, UnchainedAPI = unknown> = (
  params: {
    providers: WarehousingProvider[];
    product?: Product;
    [contextKey: string]: unknown;
  },
  unchainedAPI: UnchainedAPI,
) => Promise<WarehousingProvider[]>;

export interface WarehousingSettings {
  reservationExpiresInMinutes: number;
  paymentReservationExpiresInMinutes: number;
  getProtectedQuantity: GetProtectedQuantity;
  filterSupportedProviders: FilterProviders;
  configureSettings: (options?: WarehousingSettingsOptions) => void;
}

export type WarehousingSettingsOptions = Omit<Partial<WarehousingSettings>, 'configureSettings'>;

const nothingProtected: GetProtectedQuantity = () => 0;

const sortByCreationDate = (left: WarehousingProvider, right: WarehousingProvider) => {
  return new Date(left.created).getTime() - new Date(right.created).getTime();
};

const allProviders: FilterProviders = async ({ providers }) => {
  return providers.toSorted(sortByCreationDate);
};

export const warehousingSettings: WarehousingSettings = {
  reservationExpiresInMinutes: 10,
  paymentReservationExpiresInMinutes: 30,
  getProtectedQuantity: nothingProtected,
  filterSupportedProviders: allProviders,
  configureSettings({
    reservationExpiresInMinutes = 10,
    paymentReservationExpiresInMinutes = 30,
    getProtectedQuantity = nothingProtected,
    filterSupportedProviders = allProviders,
  } = {}) {
    warehousingSettings.reservationExpiresInMinutes = reservationExpiresInMinutes;
    warehousingSettings.paymentReservationExpiresInMinutes = paymentReservationExpiresInMinutes;
    warehousingSettings.getProtectedQuantity = getProtectedQuantity;
    warehousingSettings.filterSupportedProviders = filterSupportedProviders;
  },
};
