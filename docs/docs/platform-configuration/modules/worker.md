---
sidebar_position: 10
sidebar_label: Worker
title: Worker Module
description: Background job processing and security configuration
---

# Worker Module

The worker module manages background job processing and work queue security.

## Configuration Options

```typescript
export interface WorkerSettingsOptions {
  blacklistedVariables?: string[];
  transformRetry?: (retry: WorkData, failedWork: Work) => Promise<WorkData | null>;
}
```

### Blacklisting Variables

Security Feature.

The values of blacklisted keys are obfuscated with `******`, at any depth of the work's `input`, `result` and `error`, in Work Queue APIs (`Work.input`, `Work.result`, `Work.error` and the MCP work tools) and when publishing Events. Keys match case-insensitively.

If `blacklistedVariables` is not configured, the keys of `defaultObfuscatedFields` from `@unchainedshop/utils` are obfuscated: `password`, `newPassword`, `oldPassword`, `authorization`, `secret`, `accessKey`, `accessToken`, `token`, `code`, `text` and `html`. `code`, `text` and `html` hide login codes and the bodies of mails and SMS, which carry password reset and login links. A custom list replaces them, `[]` obfuscates nothing. To add keys, spread the defaults:

```typescript
import { defaultObfuscatedFields } from '@unchainedshop/utils';

await startPlatform({
  options: {
    worker: {
      blacklistedVariables: [...defaultObfuscatedFields, 'secret-key'],
    },
  },
});
```

A blacklisted key that holds a plain object (for example the warehousing token in the input of `EXPORT_TOKEN` work) keeps it and has its keys obfuscated in turn. The work queue stores and processes the plain values: worker adapters and the work returned by `modules.worker` see them. Event subscribers that need them read the work with `modules.worker.findWork({ workId })`. See [buildObfuscatedFieldsFilter](https://github.com/unchainedshop/unchained/blob/master/packages/utils/src/build-obfuscated-fields-filter.ts).

## Retries

Failed work with `retries` left waits for its retry. After each run over the work queue, the worker adds the retries and hands the retries on: the failed work keeps `retries: 0`. The retry:

- has the same type, priority and input;
- has one retry less;
- is pinned to the worker that `addWork` was given for the failed work, if any;
- has `retryOf` set to the failed work;
- keeps `originalWorkId` only if the failed work was forked from another one, like the mails of a `MESSAGE`.

It is scheduled after the failure at twice the time the failed work waited from `created` to `scheduled`, or 5 seconds if that was a second or less.

A unique index on `retryOf` allows one retry per failed work, so concurrent workers don't double it. Failed work that a crash left with its retries, or that was finished on an instance without the worker, is picked up by the next worker run.

`transformRetry` changes the retry before it is added, for example its `scheduled` date or `worker`. Returning `null` skips the retry. If it throws, the failed work keeps its retries and the next worker run tries again:

```typescript
await startPlatform({
  options: {
    worker: {
      transformRetry: async (retry, failedWork) => {
        if (failedWork.error?.permanent) return null;
        return { ...retry, scheduled: new Date(Date.now() + 60 * 1000) };
      },
    },
  },
});
```

## Retention

Work is deleted 30 days after it was created or is scheduled to run, whichever is later, whatever its status. Each work item stores that date as `expires`, and a TTL index on `expires` deletes it. `addWork`, `ensureOneWork` (autoscheduling) and `rescheduleWork` set it with `computeWorkExpiry({ created, scheduled })` (`WORK_RETENTION_SECONDS` is 30 days), so work scheduled more than 30 days ahead runs before it expires.

Older versions deleted work 30 days after `created`, even work that had not run yet. Migration `20261104120100` gives existing work its `expires` date and then drops the old TTL index `created_-1` (see MIGRATION.md).

## Events

| Event | Payload | Description |
|-------|---------|-------------|
| `WORK_ADDED` | work item | Emitted when work is added to the queue |
| `WORK_ALLOCATED` | work item | Emitted when work is allocated to a worker |
| `WORK_FINISHED` | work item | Emitted when work finishes (success or failure) |
| `WORK_DELETED` | work item | Emitted when work is deleted |
| `WORK_RESCHEDULED` | `{ work, oldScheduled }` | Emitted when work is rescheduled |

Payloads are copies of the work item with the blacklisted variables obfuscated (see above).

## More Information

For API usage and detailed documentation, see the [core-worker package on GitHub](https://github.com/unchainedshop/unchained/tree/master/packages/core-worker).
