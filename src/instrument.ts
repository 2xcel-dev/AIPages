/**
 * Error and speed reporting to Sentry. Imported first, so it is ready before the server starts.
 * Off unless SENTRY_DSN is set. Callers' data stays here: no inputs, results, headers or payments are sent.
 */
import * as Sentry from "@sentry/node";

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 1.0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 5,
    } satisfies Sentry.ExhaustiveDataCollection,
  });
} else {
  console.warn("[sentry] SENTRY_DSN is not set: telemetry is disabled");
}
