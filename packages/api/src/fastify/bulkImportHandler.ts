import { createLogger } from '@unchainedshop/logger';
import { checkAction } from '../acl.ts';
import { actions } from '../roles/index.ts';
import type { Context } from '../context.ts';
import { isCrossSiteRequest } from '../cross-site-request.ts';
import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

const logger = createLogger('unchained:bulk-import');

const bulkImportHandler: RouteHandlerMethod = async (
  req: FastifyRequest & { unchainedContext: Context },
  res,
) => {
  try {
    const context = req.unchainedContext;
    const query = req.query as any;

    if (isCrossSiteRequest((key) => req.headers[key] as string)) {
      res.status(403);
      return res.send({ message: 'Cross-site requests are not allowed' });
    }

    await checkAction(context, (actions as any).bulkImport);

    const input: any = {
      createShouldUpsertIfIDExists: !!query?.createShouldUpsertIfIDExists,
      updateShouldUpsertIfIDNotExists: !!query?.updateShouldUpsertIfIDNotExists,
      skipCacheInvalidation: !!query?.skipCacheInvalidation,
      remoteAddress: context.remoteAddress,
    };

    const date = new Date().toISOString();

    const file = await context.services.files.uploadFileFromStream({
      directoryName: 'bulk-import-streams',
      rawFile: Promise.resolve({ filename: `${date}.json`, createReadStream: () => req.raw }),
      meta: { isPrivate: true },
      chunkSizeBytes: 1024 * 1024 * 5, // 5MB chunks
    });

    const validationStream = await context.services.files.createDownloadStream({ fileId: file._id });
    if (!validationStream) throw new Error('Could not create download stream from uploaded file');

    await context.bulkImporter.validateEventStream(validationStream);

    input.payloadId = file._id;
    input.payloadSize = file.size;

    const purgedInput = Object.fromEntries(Object.entries(input).filter(([, value]) => Boolean(value)));

    const work = await context.modules.worker.addWork({
      type: 'BULK_IMPORT',
      input: purgedInput,
      retries: 0,
      priority: 10,
    });

    res.status(200);
    return res.send(work);
  } catch (e) {
    logger.error(e.message);
    res.status(503);
    const cause = e.cause?.issues || e.cause;
    return res.send({ name: e.name, code: e.code, message: e.message, cause });
  }
};

export default bulkImportHandler;
