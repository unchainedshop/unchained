import { Tokenizer, TokenParser, TokenType } from '@streamparser/json';
import type { Readable } from 'node:stream';

const batchSize = 64 * 1024;

// Some feeds use unquoted integer IDs. Keep the original digits when converting
// to a JS number would change them, as the previous importer did.
class ImportTokenizer extends Tokenizer {
  numberSource = '';

  protected override parseNumber(source: string) {
    this.numberSource = source;
    return super.parseNumber(source);
  }
}

// Parser errors can include the offending field's entire value. The upload
// handler logs and returns this error, so keep the public error free of payloads.
const invalidJSON = () => {
  const error = new SyntaxError('Invalid or incomplete bulk import JSON');
  error.name = 'JSONStreamError';
  throw error;
};

export async function consumeEventStream(stream: Readable, consume: (event: unknown) => Promise<void>) {
  const tokenizer = new ImportTokenizer({ stringBufferSize: batchSize });
  // As before, each top-level document in the stream can contain its own events.
  const parser = new TokenParser({ paths: ['$.events.*'], keepStack: false, separator: '' });
  const events: unknown[] = [];

  tokenizer.onError = invalidJSON;
  parser.onError = invalidJSON;
  tokenizer.onToken = (token) => {
    if (
      token.token === TokenType.NUMBER &&
      !Number.isSafeInteger(token.value) &&
      String(token.value) !== tokenizer.numberSource &&
      /^\d+$/.test(tokenizer.numberSource)
    ) {
      parser.write({ token: TokenType.STRING, value: tokenizer.numberSource });
    } else {
      parser.write(token);
    }
  };
  parser.onValue = ({ value }) => {
    if (value != null) events.push(value);
  };

  // The tokenizer emits synchronously. Drain a bounded slice before parsing more,
  // even when a GridFS chunk contains tens of thousands of small events.
  for await (const chunk of stream) {
    if (typeof chunk !== 'string' && !(chunk instanceof Uint8Array)) {
      throw new TypeError('Expected a bulk import stream of bytes or strings');
    }
    for (let i = 0; i < chunk.length; i += batchSize) {
      const end = i + batchSize;
      tokenizer.write(typeof chunk === 'string' ? chunk.slice(i, end) : chunk.subarray(i, end));
      for (const event of events) await consume(event);
      events.length = 0;
    }
  }
  tokenizer.end();
  parser.end();
}
