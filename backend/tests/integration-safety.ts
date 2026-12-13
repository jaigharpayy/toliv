export function requireSafeIntegrationDatabase(rawUrl: string, suiteName: string): string {
  if (!rawUrl) return "";

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("TEST_DATABASE_URL must be a valid MongoDB URL.");
  }

  const hostname = url.hostname.toLowerCase();
  const database = url.pathname.replace(/^\//, "");
  const isLocal = hostname === "127.0.0.1" || hostname === "localhost";
  const isReplicaSet = url.searchParams.has("replicaSet");
  const isTestDatabase = /^toliv_[a-z0-9-]+_test$/.test(database);
  const isSharedIntegrationDatabase = database === "toliv_integration_test";
  const isSuiteDatabase = database.includes(suiteName) || isSharedIntegrationDatabase;

  if (!isLocal || !isReplicaSet || !isTestDatabase || !isSuiteDatabase) {
    throw new Error(
      `TEST_DATABASE_URL must target an isolated local replica-set database named tol..._${suiteName}_test; refusing unsafe integration writes.`,
    );
  }

  if (isSharedIntegrationDatabase) {
    url.pathname = `/toliv_${suiteName}_test`;
    return url.toString();
  }

  return rawUrl;
}
