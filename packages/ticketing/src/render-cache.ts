import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { UnchainedCore } from '@unchainedshop/core';
import { MediaObjectsCollection } from '@unchainedshop/core-files';
import { buildDbIndexes, type mongodb } from '@unchainedshop/mongodb';

export interface CachedRenderKey {
  directoryName: string;
  cacheKey: string;
  fingerprint: string;
  extension: string;
  mimetype: string;
}

/**
 * Keeps one rendered file per cache key in the file storage and serves it while the fingerprint of
 * its data is unchanged; another fingerprint renders and replaces it.
 */
export const configureRenderCache = async (db: mongodb.Db) => {
  const MediaObjects = await MediaObjectsCollection(db);
  await buildDbIndexes(MediaObjects, [{ index: { path: 1, 'meta.cacheKey': 1 } as any }], {
    rebuild: false,
  });

  return async (
    { directoryName, cacheKey, fingerprint, extension, mimetype }: CachedRenderKey,
    render: () => Promise<Buffer>,
    { services }: Pick<UnchainedCore, 'services'>,
  ): Promise<NodeJS.ReadableStream> => {
    const cachedFiles = await MediaObjects.find({
      path: directoryName,
      'meta.cacheKey': cacheKey,
    } as mongodb.Filter<any>).toArray();
    const cachedFile = cachedFiles.find(({ meta }) => meta?.fingerprint === fingerprint);
    const cachedStream =
      cachedFile && (await services.files.createDownloadStream({ fileId: cachedFile._id }));
    if (cachedStream) return cachedStream;

    const rendered = await render();
    await services.files.uploadFileFromStream({
      directoryName,
      rawFile: Promise.resolve({
        filename: `${randomUUID()}.${extension}`,
        mimetype,
        createReadStream: () => Readable.from([rendered]),
      }),
      meta: { cacheKey, fingerprint },
    });
    if (cachedFiles.length) {
      await services.files.removeFiles({ fileIds: cachedFiles.map(({ _id }) => _id) });
    }
    return Readable.from([rendered]);
  };
};

export type RenderCache = Awaited<ReturnType<typeof configureRenderCache>>;
