let applicationKey: string | undefined;
let blackboxOrigin: string | undefined;

export function configureApplicationKey(input: { applicationKey?: string; blackboxUrl?: string }): void {
  if ('applicationKey' in input) {
    const trimmed = input.applicationKey?.trim() ?? '';
    applicationKey = trimmed.length > 0 ? trimmed : undefined;
  }
  if (input.blackboxUrl !== undefined) {
    const trimmed = input.blackboxUrl.trim();
    blackboxOrigin = trimmed.length > 0 ? new URL(trimmed).origin : undefined;
  }
}

export function resetApplicationKeyForTests(): void {
  applicationKey = undefined;
  blackboxOrigin = undefined;
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function withApplicationKey(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => {
    if (!applicationKey || !blackboxOrigin) return fetchImpl(input, init);
    let origin: string;
    try {
      origin = new URL(requestUrl(input)).origin;
    } catch {
      return fetchImpl(input, init);
    }
    if (origin !== blackboxOrigin) return fetchImpl(input, init);
    const headers = new Headers(init?.headers);
    headers.set('x-application-key', applicationKey);
    return fetchImpl(input, { ...init, headers });
  };
}
