import { WorkerAdapter, type IWorkerAdapter, type UnchainedCore } from '@unchainedshop/core';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { createLogger } from '@unchainedshop/logger';
import { buildDbIndexes, generateDbObjectId, type mongodb } from '@unchainedshop/mongodb';
import { pushToApplePushNotificationService } from './mobile-tickets/apple-wallet.ts';
import type { RenderCache } from './render-cache.ts';
import { RendererTypes, getRenderer, hasRenderer } from './template-registry.ts';
import { getTicketFingerprint } from './ticket-details.ts';
import type { TicketingAPI } from './index.ts';

export const APPLE_WALLET_PASSES_FILE_DIRECTORY = 'apple-wallet-passes';
export const REFRESH_WALLET_PASSES_WORK_TYPE = 'REFRESH_WALLET_PASSES';

const logger = createLogger('unchained:ticketing');

const DUPLICATE_KEY_ERROR = 11000;

/** A pass saved to Apple or Google Wallet; fingerprint and voided describe the version its holders have. */
export interface WalletPass {
  _id: string;
  tokenId: string;
  type: typeof RendererTypes.APPLE_WALLET | typeof RendererTypes.GOOGLE_WALLET;
  fingerprint: string | null;
  voided: boolean;
  created: Date;
  updated: Date;
  passTypeIdentifier?: string;
  serialNumber?: string;
  registrations?: { deviceLibraryIdentifier: string; pushToken: string }[];
  link?: string;
}

export const WalletPassesCollection = (db: mongodb.Db) =>
  db.collection<WalletPass>('ticket_wallet_passes');

const isVoided = (token: TokenSurrogate) => Boolean(token.invalidatedDate || token.meta?.cancelled);

const toSeconds = (date: Date) => new Date(Math.floor(date.getTime() / 1000) * 1000);

export const configureWalletPasses = async (
  db: mongodb.Db,
  {
    renderCache,
    versionedFingerprint,
  }: { renderCache: RenderCache; versionedFingerprint: (...data: unknown[]) => Promise<string> },
) => {
  const WalletPasses = WalletPassesCollection(db);
  await buildDbIndexes(WalletPasses, [
    { index: { tokenId: 1 } },
    {
      index: { tokenId: 1, type: 1 },
      options: { unique: true, partialFilterExpression: { type: RendererTypes.GOOGLE_WALLET } },
    },
    {
      index: { passTypeIdentifier: 1, serialNumber: 1 },
      options: { unique: true, partialFilterExpression: { type: RendererTypes.APPLE_WALLET } },
    },
    { index: { passTypeIdentifier: 1, 'registrations.deviceLibraryIdentifier': 1 } },
    { index: { voided: 1, tokenId: 1 } },
  ]);

  const fingerprintOf = async (token: TokenSurrogate, unchainedAPI: UnchainedCore) =>
    versionedFingerprint(await getTicketFingerprint(token, unchainedAPI));

  const upsertWalletPass = async (
    filter: mongodb.Filter<WalletPass>,
    update: mongodb.UpdateFilter<WalletPass>,
  ) => {
    try {
      await WalletPasses.updateOne(filter, update, { upsert: true });
    } catch (error) {
      if ((error as { code?: number })?.code !== DUPLICATE_KEY_ERROR) throw error;
      await WalletPasses.updateOne(filter, update);
    }
  };

  const announce = async (walletPass: WalletPass, fingerprint: string, voided: boolean) => {
    // Last-Modified has whole seconds, so a change must land in a later second than the last one
    const updated = new Date(Math.max(Date.now(), toSeconds(walletPass.updated).getTime() + 1000));
    const announced = await WalletPasses.findOneAndUpdate(
      { _id: walletPass._id, fingerprint: walletPass.fingerprint },
      { $set: { fingerprint, voided, updated } },
      { returnDocument: 'after' },
    );
    if (!announced?.registrations?.length) return;
    try {
      const inactivePushTokens = await pushToApplePushNotificationService(
        announced.registrations.map(({ pushToken }) => pushToken),
        announced.passTypeIdentifier,
      );
      if (inactivePushTokens.length) {
        await WalletPasses.updateOne(
          { _id: announced._id },
          { $pull: { registrations: { pushToken: { $in: inactivePushTokens } } } },
        );
      }
    } catch (error) {
      logger.error(error);
    }
  };

  const announceAppleWalletPasses = async (token: TokenSurrogate, fingerprint: string) => {
    const outdatedPasses = await WalletPasses.find({
      tokenId: token._id,
      type: RendererTypes.APPLE_WALLET,
      fingerprint: { $ne: fingerprint },
    }).toArray();
    for (const walletPass of outdatedPasses) {
      await announce(walletPass, fingerprint, isVoided(token));
    }
  };

  /**
   * The pkpass of a ticket, rendered only when its data changed since the cached one. Saved passes
   * of a changed ticket are announced to their devices first. With `ifModifiedSince`, a pass that
   * has not changed since comes without a file.
   */
  const loadAppleWalletPass = async (
    token: TokenSurrogate,
    unchainedAPI: UnchainedCore,
    { walletPass, ifModifiedSince }: { walletPass?: WalletPass; ifModifiedSince?: Date } = {},
  ): Promise<{ lastModified?: Date; pass?: NodeJS.ReadableStream }> => {
    const fingerprint = await fingerprintOf(token, unchainedAPI);
    await announceAppleWalletPasses(token, fingerprint);
    const current =
      walletPass && walletPass.fingerprint !== fingerprint
        ? await WalletPasses.findOne({ _id: walletPass._id })
        : walletPass;
    const lastModified = current ? toSeconds(current.updated) : undefined;
    if (lastModified && ifModifiedSince && ifModifiedSince.getTime() >= lastModified.getTime()) {
      return { lastModified };
    }

    const pass = await renderCache(
      {
        directoryName: APPLE_WALLET_PASSES_FILE_DIRECTORY,
        cacheKey: token._id,
        fingerprint,
        extension: 'pkpass',
        mimetype: 'application/vnd.apple.pkpass',
      },
      async () => {
        const rendered = await getRenderer(RendererTypes.APPLE_WALLET)(token, unchainedAPI);
        const { passTypeIdentifier, serialNumber } = rendered;
        if (passTypeIdentifier && serialNumber) {
          const now = new Date();
          await upsertWalletPass(
            { type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber },
            {
              $setOnInsert: {
                _id: generateDbObjectId(),
                tokenId: token._id,
                fingerprint,
                voided: isVoided(token),
                registrations: [],
                created: now,
                updated: now,
              },
            },
          );
        }
        return rendered.asBuffer();
      },
      unchainedAPI,
    );
    return { lastModified, pass };
  };

  const renderGoogleWalletPass = async (
    token: TokenSurrogate,
    unchainedAPI: UnchainedCore,
    fingerprint: string,
  ) => {
    const rendered = await getRenderer(RendererTypes.GOOGLE_WALLET)(token, unchainedAPI);
    const link = typeof rendered === 'string' ? rendered : await rendered?.asURL();
    if (!link) return null;
    if (!['https:', 'http:'].includes(new URL(link).protocol)) {
      throw new Error(`Google Wallet renderer returned an unsupported link for token ${token._id}`);
    }
    const now = new Date();
    await upsertWalletPass(
      { tokenId: token._id, type: RendererTypes.GOOGLE_WALLET },
      {
        $set: { fingerprint, voided: isVoided(token), link, updated: now },
        $setOnInsert: { _id: generateDbObjectId(), created: now },
      },
    );
    return link;
  };

  /** The Google Wallet save link of a ticket, rendered only when its data changed since the last one. */
  const loadGoogleWalletPass = async (token: TokenSurrogate, unchainedAPI: UnchainedCore) => {
    const fingerprint = await fingerprintOf(token, unchainedAPI);
    const walletPass = await WalletPasses.findOne({
      tokenId: token._id,
      type: RendererTypes.GOOGLE_WALLET,
    });
    if (walletPass?.link && walletPass.fingerprint === fingerprint) return walletPass.link;
    return renderGoogleWalletPass(token, unchainedAPI, fingerprint);
  };

  const refreshTicketWalletPasses = async (token: TokenSurrogate, unchainedAPI: UnchainedCore) => {
    const fingerprint = await fingerprintOf(token, unchainedAPI);
    if (hasRenderer(RendererTypes.APPLE_WALLET)) await announceAppleWalletPasses(token, fingerprint);
    if (
      hasRenderer(RendererTypes.GOOGLE_WALLET) &&
      (await WalletPasses.countDocuments(
        { tokenId: token._id, type: RendererTypes.GOOGLE_WALLET, fingerprint: { $ne: fingerprint } },
        { limit: 1 },
      ))
    ) {
      await renderGoogleWalletPass(token, unchainedAPI, fingerprint);
    }
  };

  /**
   * Brings the saved passes of a ticket up to date: Apple devices are told to fetch the pass again
   * and Google objects are rendered again. Without a ticket, it does so for the passes still shown
   * as valid whose ticket was redeemed or cancelled since.
   */
  const refreshWalletPasses = async (unchainedAPI: UnchainedCore, tokenId?: string) => {
    if (tokenId) {
      const token = await unchainedAPI.modules.warehousing.findToken({ tokenId });
      if (token) await refreshTicketWalletPasses(token, unchainedAPI);
      return;
    }
    const tokenIds = await WalletPasses.distinct('tokenId', { voided: false });
    if (!tokenIds.length) return;
    const voidedTokens = await unchainedAPI.modules.warehousing.findTokens({
      _id: { $in: tokenIds },
      invalidatedDate: { $ne: null },
    });
    for (const token of voidedTokens) {
      try {
        await refreshTicketWalletPasses(token, unchainedAPI);
      } catch (error) {
        logger.error(error);
      }
    }
  };

  /** Refreshes the saved passes of a ticket in the background; tickets without one need nothing. */
  const requestWalletPassRefresh = async (modules: UnchainedCore['modules'], tokenId: string) => {
    if (!(await WalletPasses.countDocuments({ tokenId }, { limit: 1 }))) return null;
    return modules.worker.addWork({ type: REFRESH_WALLET_PASSES_WORK_TYPE, input: { tokenId } });
  };

  const findAppleWalletPass = (passTypeIdentifier: string, serialNumber: string) =>
    WalletPasses.findOne({ type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber });

  const registerDeviceForAppleWalletPass = async (
    passTypeIdentifier: string,
    serialNumber: string,
    { deviceLibraryIdentifier, pushToken }: { deviceLibraryIdentifier: string; pushToken: string },
  ) => {
    const result = await WalletPasses.updateOne(
      {
        type: RendererTypes.APPLE_WALLET,
        passTypeIdentifier,
        serialNumber,
        'registrations.deviceLibraryIdentifier': { $ne: deviceLibraryIdentifier },
      },
      { $push: { registrations: { deviceLibraryIdentifier, pushToken } } },
    );
    return Boolean(result.modifiedCount);
  };

  const unregisterDeviceForAppleWalletPass = async (
    passTypeIdentifier: string,
    serialNumber: string,
    deviceLibraryIdentifier: string,
  ) => {
    const result = await WalletPasses.updateOne(
      { type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber },
      { $pull: { registrations: { deviceLibraryIdentifier } } },
    );
    return Boolean(result.modifiedCount);
  };

  const findUpdatedAppleWalletPasses = (
    passTypeIdentifier: string,
    deviceLibraryIdentifier: string,
    passesUpdatedSince?: Date,
  ) =>
    WalletPasses.find({
      type: RendererTypes.APPLE_WALLET,
      passTypeIdentifier,
      'registrations.deviceLibraryIdentifier': deviceLibraryIdentifier,
      ...(passesUpdatedSince && { updated: { $gt: passesUpdatedSince } }),
    }).toArray();

  return {
    loadAppleWalletPass,
    loadGoogleWalletPass,
    refreshWalletPasses,
    requestWalletPassRefresh,
    findAppleWalletPass,
    registerDeviceForAppleWalletPass,
    unregisterDeviceForAppleWalletPass,
    findUpdatedAppleWalletPasses,
  };
};

/** Refreshes the saved passes of the ticket in its input, else of all redeemed and cancelled tickets. */
export const RefreshWalletPassesWorker: IWorkerAdapter<{ tokenId?: string }, void> = {
  ...WorkerAdapter,

  key: 'shop.unchained.worker.refresh-wallet-passes',
  label: 'Refresh saved wallet passes',
  version: '1.0.0',
  type: REFRESH_WALLET_PASSES_WORK_TYPE,

  doWork: async ({ tokenId } = {}, unchainedAPI) => {
    try {
      await (unchainedAPI as TicketingAPI).modules.passes.refreshWalletPasses(unchainedAPI, tokenId);
      return { success: true };
    } catch (err) {
      return { success: false, error: { name: err.name, message: err.message, stack: err.stack } };
    }
  },
};
