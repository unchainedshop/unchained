export type GetProtectedQuantity = (input: {
  productId: string;
  orderId?: string;
}) => number | Promise<number>;

export interface WarehousingSettings {
  reservationExpiresInMinutes: number;
  paymentReservationExpiresInMinutes: number;
  getProtectedQuantity: GetProtectedQuantity;
  configureSettings: (options?: WarehousingSettingsOptions) => void;
}

export type WarehousingSettingsOptions = Omit<Partial<WarehousingSettings>, 'configureSettings'>;

const nothingProtected: GetProtectedQuantity = () => 0;

export const warehousingSettings: WarehousingSettings = {
  reservationExpiresInMinutes: 10,
  paymentReservationExpiresInMinutes: 30,
  getProtectedQuantity: nothingProtected,
  configureSettings({
    reservationExpiresInMinutes = 10,
    paymentReservationExpiresInMinutes = 30,
    getProtectedQuantity = nothingProtected,
  } = {}) {
    warehousingSettings.reservationExpiresInMinutes = reservationExpiresInMinutes;
    warehousingSettings.paymentReservationExpiresInMinutes = paymentReservationExpiresInMinutes;
    warehousingSettings.getProtectedQuantity = getProtectedQuantity;
  },
};
