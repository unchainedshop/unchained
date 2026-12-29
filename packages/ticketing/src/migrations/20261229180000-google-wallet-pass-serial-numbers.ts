import type { MigrationRepository } from '@unchainedshop/mongodb';
import { WalletPassesCollection } from '../wallet-passes.ts';
import { RendererTypes } from '../template-registry.ts';

export default function migrateGoogleWalletPassSerialNumbers(repository: MigrationRepository) {
  repository?.register({
    id: 20261229180000,
    name: 'Give Google Wallet pass records the serial number of their object',
    up: async () => {
      await WalletPassesCollection(repository.db).updateMany(
        { type: RendererTypes.GOOGLE_WALLET, serialNumber: { $exists: false } },
        [{ $set: { serialNumber: '$tokenId' } }],
      );
    },
  });
}
