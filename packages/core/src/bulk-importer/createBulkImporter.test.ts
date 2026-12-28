import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import createBulkImporterFactory from './createBulkImporter.ts';

const { createBulkImporter, validateEventStream, pipeEventStream } = createBulkImporterFactory({}, {});

const prepareStream = (stream: Readable, prepare: (event: any) => Promise<void>) =>
  pipeEventStream(stream, { ...createBulkImporter({}), prepare }, {} as any);

describe('Bulk import streams', () => {
  it('selects only events.* across byte boundaries and preserves nested payloads', async () => {
    const event = {
      entity: 'PRODUCT',
      operation: 'REMOVE',
      payload: { _id: 'café 🏔', data: [{ text: 'quote " slash \\ ]},\n', events: [null, true] }] },
    };
    const json = JSON.stringify({ meta: { events: [{}] }, events: [null, event], footer: [{}] });
    const bytes = Array.from(Buffer.from(json), (byte) => Buffer.of(byte));
    await validateEventStream(Readable.from(bytes));
    const prepared: unknown[] = [];
    await prepareStream(Readable.from(bytes), async (value) => {
      prepared.push(value);
    });
    assert.deepEqual(prepared, [event]);
  });

  it('preserves large integer IDs and ordinary numbers across successive documents', async () => {
    const stream = Readable.from([
      '{"events":[{"payload":{"_id":900719925',
      '4740993,"price":12.5}}]}\n{"events":{"second":{"payload":{"quantity":2}}}}',
    ]);
    const prepared: unknown[] = [];
    await prepareStream(stream, async (event) => {
      prepared.push(event.payload);
    });
    assert.deepEqual(prepared, [{ _id: '9007199254740993', price: 12.5 }, { quantity: 2 }]);
  });

  it('processes large streams in order without reading to the end or overlapping preparations', async () => {
    const perChunk = 2500;
    const chunkCount = 4;
    const text = 'x'.repeat(2048);
    function* chunks() {
      yield '{"events":[';
      for (let i = 0; i < chunkCount; i++) {
        const event = JSON.stringify({
          entity: 'PRODUCT',
          operation: 'REMOVE',
          payload: { _id: String(i), text },
        });
        yield Buffer.from((i ? ',' : '') + Array(perChunk).fill(event).join(','));
      }
      yield ']}';
    }

    await validateEventStream(Readable.from(chunks()));
    const stream = Readable.from(chunks(), { highWaterMark: 1 });
    let count = 0;
    await prepareStream(stream, async ({ payload }) => {
      const index = count;
      if (index % perChunk === 0) {
        await setImmediate();
        assert.equal(stream.readableEnded, false);
      }
      assert.equal(count, index);
      assert.equal(payload._id, String(Math.floor(index / perChunk)));
      assert.equal(payload.text.length, text.length);
      count++;
    });
    assert.equal(count, perChunk * chunkCount);
  });

  it('stops on a schema error before parsing the rest of a large chunk', async () => {
    const invalid = '{"events":[{"entity":"PRODUCT","operation":"REMOVE","payload":{}}';
    const stream = Readable.from([Buffer.from(invalid + ' '.repeat(128 * 1024) + '!')]);
    await assert.rejects(validateEventStream(stream), /PRODUCT.remove/);
    assert.equal(stream.destroyed, true);
  });

  it('propagates stream and handler errors', async () => {
    const failure = new Error('read failed');
    function* broken() {
      yield '{"events":[';
      throw failure;
    }
    await assert.rejects(validateEventStream(Readable.from(broken())), failure);
    await assert.rejects(
      prepareStream(Readable.from(['{"events":[{},{}]}']), async () => {
        throw new Error('prepare failed');
      }),
      /prepare failed/,
    );
  });

  it('rejects malformed and truncated JSON on both passes', async () => {
    for (const input of ['{"events":[', '{"events":[]', '{"events":["unterminated', '{"events":[]}!']) {
      await assert.rejects(validateEventStream(Readable.from([input])), SyntaxError);
      await assert.rejects(
        prepareStream(Readable.from([input]), async () => undefined),
        SyntaxError,
      );
    }
  });
});
