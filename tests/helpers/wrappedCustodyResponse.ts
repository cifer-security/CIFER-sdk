import { encryptPayload } from '../../src/local/encrypt.js';

export async function wrappedCustodyResponse(
  init: RequestInit | undefined,
  fields: {
    principalId: string;
    publicKey: string;
    seed: string;
    nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending';
    email?: string;
  },
): Promise<Response> {
  const sent = JSON.parse(String(init?.body)) as { mlkemPublicKey?: string };
  if (typeof sent.mlkemPublicKey !== 'string') {
    throw new Error('mlkemPublicKey missing');
  }
  const wrapped = await encryptPayload({
    publicKey: sent.mlkemPublicKey,
    plaintext: fields.seed,
    outputFormat: 'base64',
  });
  return new Response(
    JSON.stringify({
      principalId: fields.principalId,
      publicKey: fields.publicKey,
      privateKey: {
        cifer: wrapped.cifer,
        encryptedMessage: wrapped.encryptedMessage,
      },
      nodeRegistrationStatus: fields.nodeRegistrationStatus,
      ...(fields.email ? { email: fields.email } : {}),
    }),
    { status: 200 },
  );
}
