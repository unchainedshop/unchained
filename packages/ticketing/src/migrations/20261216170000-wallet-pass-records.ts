import { MediaObjectsCollection } from '@unchainedshop/core-files';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { generateDbObjectId, type MigrationRepository } from '@unchainedshop/mongodb';
import {
  TicketRendersCollection,
  WalletPassesCollection,
  isVoided,
  type WalletPass,
} from '../wallet-passes.ts';
import { RendererTypes } from '../template-registry.ts';

const PASS_FILE_INDEXES = [
  'path_1_meta.passTypeIdentifier_1_meta.serialNumber_1',
  'path_1_meta.passTypeIdentifier_1_meta.registrations.deviceLibraryIdentifier_1',
  'path_1_meta.rawData._id_1_created_-1',
];

export default function migrateWalletPassRecords(repository: MigrationRepository) {
  repository?.register({
    id: 20261216170000,
    name: 'Move Apple Wallet pass files to wallet pass and render records',
    up: async ({ logger }) => {
      const MediaObjects = await MediaObjectsCollection(repository.db);
      const WalletPasses = WalletPassesCollection(repository.db);
      const TicketRenders = TicketRendersCollection(repository.db);
      const passFiles = MediaObjects.find({
        path: 'apple-wallet-passes',
        'meta.rawData._id': { $exists: true },
      });
      let migrated = 0;

      for await (const file of passFiles) {
        const { rawData, passTypeIdentifier, serialNumber, registrations } = file.meta as {
          rawData: TokenSurrogate;
          passTypeIdentifier?: string;
          serialNumber?: string;
          registrations?: WalletPass['registrations'];
        };
        if (passTypeIdentifier && serialNumber) {
          await WalletPasses.updateOne(
            { type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber },
            {
              $setOnInsert: {
                _id: generateDbObjectId(),
                tokenId: rawData._id,
                fingerprint: null,
                voided: isVoided(rawData),
                created: file.created,
                updated: file.updated ?? file.created,
              },
              $addToSet: { registrations: { $each: registrations ?? [] } },
            },
            { upsert: true },
          );
        }
        await TicketRenders.updateOne(
          { _id: rawData._id },
          {
            $setOnInsert: {
              fileId: file._id,
              fingerprint: null,
              created: file.created,
              updated: file.updated ?? file.created,
            },
          },
          { upsert: true },
        );
        await MediaObjects.updateOne(
          { _id: file._id },
          {
            $unset: {
              'meta.rawData': 1,
              'meta.passTypeIdentifier': 1,
              'meta.serialNumber': 1,
              'meta.registrations': 1,
            },
          },
        );
        migrated += 1;
      }

      for (const indexName of PASS_FILE_INDEXES) {
        try {
          await MediaObjects.dropIndex(indexName);
        } catch (error) {
          if ((error as { codeName?: string })?.codeName !== 'IndexNotFound') throw error;
        }
      }
      logger?.info(`Wallet passes: ${migrated} Apple Wallet pass file(s) moved to pass records`);
    },
  });
}
