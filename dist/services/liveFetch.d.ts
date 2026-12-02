export type LiveFetchResult = {
    ok: true;
    finalUrl: string;
    status: number;
    contentType: string;
    headers: Record<string, string>;
    body: string;
} | {
    ok: false;
    statusCode: number;
    error: string;
};
export declare function fetchPublicWebPage(rawUrl: string, opts?: {
    timeoutMs?: number;
    maxRedirects?: number;
    maxBytes?: number;
    headers?: Record<string, string>;
}): Promise<LiveFetchResult>;
//# sourceMappingURL=liveFetch.d.ts.map