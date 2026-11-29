const crypto = require("crypto");
const {
  TAG_SIZE,
  NONCE_SIZE,
  requireApiBase,
  getArg,
  assert,
  base64UrlEncode,
  buildHeader,
  createUploadSession,
  abortUpload,
  report,
} = require("./scripts/verify-lib");

async function main() {
  const apiBase = requireApiBase();
  const attempts = parseInt(getArg("attempts", "20"), 10);
  const chunkSize = 2 * 1024 * 1024;
  const fileSize = 1000000000;
  const fileName = "quota-probe.bin";
  const nonce = crypto.randomBytes(NONCE_SIZE);
  const { header, chunkCount, chunkSizes } = buildHeader({ fileName, fileSize, chunkSize, nonce });
  const opened = [];

  try {
    for (let i = 0; i < attempts; i++) {
      try {
        const session = await createUploadSession(apiBase, {
          fileName,
          fileSize,
          mimeType: "application/octet-stream",
          chunkCount,
          chunkSize,
          header: base64UrlEncode(header),
          ciphertextSizes: chunkSizes.map((size) => size + TAG_SIZE),
        });
        opened.push(session);
        report("reservation accepted", true, `${opened.length} GB reserved`);
      } catch (error) {
        if (error.status === 507) {
          report("quota is enforced", true, `507 after ${opened.length} reservations`);
          return;
        }
        throw error;
      }
    }
    throw new Error(`no 507 after ${attempts} one-gigabyte reservations`);
  } finally {
    for (const session of opened) {
      await abortUpload(apiBase, session.sessionId, session.uploadToken);
    }
  }
}

main().catch((error) => {
  report("quota test", false, error.message);
  process.exit(1);
});
