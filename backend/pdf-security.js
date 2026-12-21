const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { createReadStream } = require("node:fs");
const { secureTempManager } = require("./services/secureTemp");
const { runPdfProcess } = require("./compression/runPdfProcess");

const errors = {
  PASSWORD_CONFIRMATION: "Enter matching passwords.",
  PASSWORD_LIMIT: "Use up to 127 UTF-8 bytes for AES-256 or 32 ASCII characters for AES-128.",
  SIGNED: "Digitally signed PDFs cannot be modified without invalidating their signatures.",
  INVALID_PDF: "This PDF is corrupted or could not be read.",
  WRONG_PASSWORD: "The password did not open this PDF.",
  OWNER_REQUIRED: "Enter the owner password to remove these restrictions.",
  NOT_ENCRYPTED: "This PDF is already unlocked.",
  ALREADY_ENCRYPTED: "Unlock the PDF before adding new protection.",
  UNSUPPORTED: "This PDF uses unsupported encryption.",
  VERIFY_FAILED: "The PDF could not be processed and verified.",
};

module.exports = function registerPdfSecurity(app, python, uploads) {
  const limit = require('./services/passwordAttempts').passwordAttemptGuard;
  const receive = uploads.single("file");

  for (const action of ["unlock", "protect"]) {
    const middleware = action === "unlock" ? [limit, receive] : [receive];
    app.post("/pdf/" + action, ...middleware, uploads.wrap(async (req, res) => {
      let dir;
      const controller = new AbortController();
      const cancel = () => controller.abort();
      res.once("close", cancel);
      try {
        let options;
        try { options = JSON.parse(req.body.options); } catch { /* Invalid form. */ }
        delete req.body.options;
        if (!req.file || !options || typeof options.password !== "string" ||
            Buffer.byteLength(options.password) > (action === "unlock" ? 1024 : 127) ||
            !((action === "unlock" ? ["unlock", "restrictions"] : ["open", "restrict"]).includes(options.mode)) ||
            (action === "protect" && (![4, 6].includes(options.revision) ||
              !Array.isArray(options.blocks) || options.blocks.some(flag => !["printing", "copying", "editing"].includes(flag)) ||
              (options.mode === "restrict" && options.blocks.length === 0)))) {
          return res.status(400).json({ error: "Check the PDF and password settings." });
        }
        controller.signal.throwIfAborted();
        dir = secureTempManager.generateTempWorkDir();
        const input = req.file.path;
        const output = path.join(dir, "output.pdf");
        const { stdout } = await runPdfProcess(python(), [path.join(__dirname, "pdf_security.py"), input, output], {
          stdin: Buffer.from(JSON.stringify(options), "utf8"), signal: controller.signal, timeout: 90_000,
        });
        const { status } = JSON.parse(stdout);
        if (status !== "OK") return res.status(422).json({ error: errors[status] || errors.VERIFY_FAILED, code: status });
        res.set({ "Content-Type": "application/pdf", "Cache-Control": "no-store",
          "Content-Disposition": 'attachment; filename="' + action + 'ed.pdf"' });
        await pipeline(createReadStream(output), res, { signal: controller.signal });
      } catch (error) {
        if (!controller.signal.aborted && !res.headersSent) {
          res.status(error.code === "TIMEOUT" ? 504 : 500).json({ error: errors.VERIFY_FAILED });
        }
      } finally {
        res.removeListener("close", cancel);
        if (dir) secureTempManager.cleanupTempFiles(dir);
      }
    }));
  }
};
