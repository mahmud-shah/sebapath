import { RequestBodyError } from './request-body-error';

export async function readLimitedJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('INVALID_BODY_SIZE_LIMIT');
  }

  const mediaType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

  if (mediaType !== 'application/json') {
    throw new RequestBodyError('UNSUPPORTED_MEDIA_TYPE', 415);
  }

  if (request.body === null) {
    throw new RequestBodyError('INVALID_JSON', 400);
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });

  let receivedBytes = 0;
  let text = '';

  try {
    while (true) {
      const chunk = await reader.read();

      if (chunk.done) {
        break;
      }

      receivedBytes += chunk.value.byteLength;

      if (receivedBytes > maxBytes) {
        throw new RequestBodyError('BODY_TOO_LARGE', 413);
      }

      text += decoder.decode(chunk.value, { stream: true });
    }

    text += decoder.decode();

    const parsed: unknown = JSON.parse(text);

    return parsed;
  } catch (error: unknown) {
    await reader.cancel().catch(() => undefined);

    if (error instanceof RequestBodyError) {
      throw error;
    }

    throw new RequestBodyError('INVALID_JSON', 400);
  } finally {
    reader.releaseLock();
  }
}
