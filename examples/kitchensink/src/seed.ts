import { DeliveryProviderType } from '@unchainedshop/core-delivery';
import { PaymentProviderType } from '@unchainedshop/core-payment';
import type { UnchainedCore } from '@unchainedshop/core';

const logger = console;
const {
  UNCHAINED_COUNTRY,
  UNCHAINED_CURRENCY,
  UNCHAINED_LANG,
  UNCHAINED_MAIL_RECIPIENT,
  UNCHAINED_SEED_PASSWORD,
  EMAIL_FROM,
} = process.env;

const seedPassword =
  UNCHAINED_SEED_PASSWORD === 'generate'
    ? crypto.randomUUID().split('-').pop()
    : UNCHAINED_SEED_PASSWORD;

export default async (unchainedAPI: UnchainedCore) => {
  const { modules, services } = unchainedAPI;
  try {
    const ensureVerifiedUser = async ({ email, roles = [], tags = [], username }) => {
      const userId =
        (await modules.users.findUserByUsername(username))?._id ??
        (
          await services.users.createUser(
            {
              email,
              guest: false,
              initialPassword: seedPassword ? true : undefined,
              password: seedPassword ? seedPassword : undefined,
              roles,
              tags,
              username,
            },
            { skipMessaging: true },
          )
        )._id;
      await modules.users.verifyEmail(userId, email);
    };

    const isInitialized = (await modules.users.count({ username: 'admin' })) > 0;

    await ensureVerifiedUser({
      email: 'admin@unchained.local',
      roles: ['admin'],
      username: 'admin',
    });

    // Recreate these fixtures on startup after destructive local permission tests.
    await Promise.all([
      ensureVerifiedUser({
        email: 'user-manager@unchained.local',
        roles: ['userManager'],
        username: 'user-manager',
      }),
      ensureVerifiedUser({
        email: 'user-manager-peer@unchained.local',
        roles: ['userManager'],
        username: 'user-manager-peer',
      }),
      ensureVerifiedUser({
        email: 'readonly-customer@unchained.local',
        tags: ['permission-test-readonly'],
        username: 'readonly-customer',
      }),
      ensureVerifiedUser({
        email: 'managed-customer@unchained.local',
        tags: ['permission-test-managed'],
        username: 'managed-customer',
      }),
      ensureVerifiedUser({
        email: 'disposable-customer@unchained.local',
        tags: ['permission-test-disposable'],
        username: 'disposable-customer',
      }),
    ]);

    if (isInitialized) return;

    const languages = await Promise.all(
      [UNCHAINED_LANG ? UNCHAINED_LANG.toLowerCase() : 'de'].map(async (code) => {
        const languageId = await modules.languages.create({
          isoCode: code,
          isActive: true,
        });
        const language = await modules.languages.findLanguage({ languageId });
        return language.isoCode;
      }),
    );

    // Seed currencies - always include CHF and USD for demo data compatibility
    const currencyConfigs = [
      { isoCode: 'CHF', isActive: true },
      { isoCode: 'USD', isActive: true },
    ];
    if (UNCHAINED_CURRENCY && !['CHF', 'USD'].includes(UNCHAINED_CURRENCY.toUpperCase())) {
      currencyConfigs.push({ isoCode: UNCHAINED_CURRENCY.toUpperCase(), isActive: true });
    }

    const currencies = await Promise.all(
      currencyConfigs.map(async (config) => {
        const currencyId = await modules.currencies.create(config);
        const currency = await modules.currencies.findCurrency({ currencyId });
        return currency.isoCode;
      }),
    );

    // Seed countries - always include CH and US for demo data compatibility
    const countryConfigs = [
      { isoCode: 'CH', isActive: true, defaultCurrencyCode: 'CHF' },
      { isoCode: 'US', isActive: true, defaultCurrencyCode: 'USD' },
    ];
    if (UNCHAINED_COUNTRY && !['CH', 'US'].includes(UNCHAINED_COUNTRY.toUpperCase())) {
      countryConfigs.push({
        isoCode: UNCHAINED_COUNTRY.toUpperCase(),
        isActive: true,
        defaultCurrencyCode: UNCHAINED_CURRENCY?.toUpperCase() || 'CHF',
      });
    }

    const countries = await Promise.all(
      countryConfigs.map(async (config) => {
        const countryId = await modules.countries.create(config);
        const country = await modules.countries.findCountry({ countryId });
        return country.isoCode;
      }),
    );

    const deliveryProvider = await modules.delivery.create({
      adapterKey: 'shop.unchained.delivery.send-message',
      type: DeliveryProviderType.SHIPPING,
      configuration: [
        {
          key: 'from',
          value: EMAIL_FROM || 'hello@unchained.local',
        },
        {
          key: 'to',
          value: UNCHAINED_MAIL_RECIPIENT || 'orders@unchained.local',
        },
      ],
    });

    const paymentProvider = await modules.payment.paymentProviders.create({
      adapterKey: 'shop.unchained.invoice',
      type: PaymentProviderType.INVOICE,
      configuration: [],
      created: new Date(),
    });

    logger.log(`initialized database with
countries: ${countries.join(',')}
currencies: ${currencies.join(',')}
languages: ${languages.join(',')}
deliveryProvider: ${deliveryProvider._id} (${deliveryProvider.adapterKey})
paymentProvider: ${paymentProvider._id} (${paymentProvider.adapterKey})
admin user: admin@unchained.local / ${seedPassword}
user manager: user-manager@unchained.local / ${seedPassword}`);
  } catch (e) {
    logger.error(e);
  }
};
