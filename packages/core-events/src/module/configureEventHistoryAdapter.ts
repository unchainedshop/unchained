import { getEmitHistoryAdapter, setEmitHistoryAdapter, type EmitAdapter } from '@unchainedshop/events';
import type { RawPayloadType } from '@unchainedshop/events';
import { buildObfuscatedFieldsFilter } from '@unchainedshop/utils';

export const configureEventHistoryAdapter = (
  createFn: ({ type, payload }: RawPayloadType<any> & { type: string }) => Promise<unknown>,
) => {
  if (!getEmitHistoryAdapter()) {
    const removePrivateFields = buildObfuscatedFieldsFilter();
    const adapter: EmitAdapter = {
      subscribe: () => {
        // Do nothing
      },
      publish: async (eventName, { payload }) => {
        await createFn({
          type: eventName,
          payload: removePrivateFields(payload),
        });
      },
    };
    setEmitHistoryAdapter(adapter);
  }
};
