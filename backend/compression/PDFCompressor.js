/**
 * PDF Compressor
 * Uses pikepdf and qpdf for PDF optimization
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { runPdfProcess } = require('./runPdfProcess');
const { BaseCompressor } = require('./BaseCompressor');
const { CompressionError, COMPRESSION_ERROR_CODES, PDF_COMPRESSION_LEVELS, PDF_COMPRESSION_MODES, DEFAULT_COMPRESSION_MODE, DEFAULT_COMPRESSION_LEVEL, targetKbToBytes } = require('./types');

const PDF_COMPRESSOR_SCRIPT = path.join(__dirname, 'pdf_compressor.py');

const PDF_SIGNATURES = [
  { offset: 0, bytes: [0x25, 0x50, 0x44, 0x46], format: 'pdf' }, // %PDF
];

class PDFCompressor extends BaseCompressor {
  constructor() {
    super();
    this.maxFileSize = this.getMaxFileSize('pdf');
  }

  async checkPDFCompressorToolingCached() {
    return this.checkToolingCached('pdf-compression', async () => {
      const pythonBin = this.getPythonBin();
      try {
        const result = await this.runCommand(pythonBin, [PDF_COMPRESSOR_SCRIPT, '--check'], {
          timeout: 30000,
        });

        const lastLine = result.stdout.trim().split('\n').pop();
        const parsed = JSON.parse(lastLine);

        if (!parsed.success) {
          throw new CompressionError(
            `PDF compressor dependencies not available: ${parsed.error}`,
            COMPRESSION_ERROR_CODES.MISSING_DEPENDENCY,
            { details: parsed }
          );
        }
        return parsed;
      } catch (err) {
        if (err instanceof CompressionError) throw err;
        throw new CompressionError(
          'PDF compression service unavailable',
          COMPRESSION_ERROR_CODES.MISSING_DEPENDENCY,
          { originalError: err.message }
        );
      }
    });
  }

  async compress({ inputBuffer, inputFormat, options = {}, signal }) {
    signal?.throwIfAborted();
    // Validate input format
    if (inputFormat !== 'pdf') {
      throw new CompressionError(
        `Unsupported input format for PDF compression: ${inputFormat}`,
        COMPRESSION_ERROR_CODES.UNSUPPORTED_FORMAT
      );
    }

    this.validateFileSize(inputBuffer, this.maxFileSize);

    // Validate PDF signature
    const detectedFormat = this.validateFileSignature(inputBuffer, PDF_SIGNATURES);
    if (!detectedFormat) {
      throw new CompressionError(
        'File is not a valid PDF',
        COMPRESSION_ERROR_CODES.INVALID_INPUT
      );
    }

    // Get compression mode and level
    const mode = options.mode && Object.values(PDF_COMPRESSION_MODES).includes(options.mode)
      ? options.mode
      : DEFAULT_COMPRESSION_MODE;
    const level = options.level || DEFAULT_COMPRESSION_LEVEL;
    if (!Object.values(PDF_COMPRESSION_LEVELS).includes(level)) {
      throw new CompressionError(
        `Invalid compression level: ${level}. Must be one of: ${Object.values(PDF_COMPRESSION_LEVELS).join(', ')}`,
        COMPRESSION_ERROR_CODES.INVALID_INPUT
      );
    }

    // Target size (decimal KB -> passed to Python which multiplies by 1,000)
    let targetKb = null;
    if (mode === 'target') {
      targetKb = options.targetKb != null ? Number(options.targetKb) : null;
      if (!Number.isFinite(targetKb) || targetKb < 1 || targetKb > 10240) {
        throw new CompressionError(
          `Invalid target size: must be between 1 and 10240 KB (decimal, 1 KB = 1,000 bytes)`,
          COMPRESSION_ERROR_CODES.INVALID_INPUT
        );
      }
    }

    const allowGrayscale = options.allowGrayscale === 'true' || options.allowGrayscale === true;
    const allowExtreme = options.allowExtreme === 'true' || options.allowExtreme === true;
    const targetPriority = options.targetPriority === 'true' || options.targetPriority === true;
    if (options.targetPriority !== undefined &&
        ![true, false, 'true', 'false'].includes(options.targetPriority)) {
      throw new CompressionError('targetPriority must be a boolean', COMPRESSION_ERROR_CODES.INVALID_INPUT);
    }
    if ((targetPriority && mode !== 'target') ||
        (mode === 'target' && targetPriority !== allowExtreme)) {
      throw new CompressionError(
        'Target Priority requires explicit rasterization consent in target mode.',
        COMPRESSION_ERROR_CODES.INVALID_INPUT
      );
    }

    const workDir = path.resolve(this.generateTempWorkDir());
    const inputPath = path.join(workDir, 'input.pdf');
    const outputPath = path.join(workDir, 'output.pdf');

    try {
      fs.writeFileSync(inputPath, inputBuffer, { mode: 0o600 });

      const pythonBin = this.getPythonBin();
      const gsArgs = [
        PDF_COMPRESSOR_SCRIPT,
        inputPath,
        outputPath,
        mode,
        level,
      ];
      if (mode === 'target') {
        gsArgs.push(String(targetKb));
      } else {
        gsArgs.push('');
      }
      gsArgs.push(allowGrayscale ? '1' : '0');
      gsArgs.push(allowExtreme ? '1' : '0');
      gsArgs.push(targetPriority ? '1' : '0');

      // Target-size work must use the engine that owns target search and
      // validation. Level mode intentionally retains the configured legacy
      // default so Low/Recommended/High behavior is unchanged.
      const levelEngine = (process.env.ZIPDROP_PDF_ENGINE || 'mupdf').trim().toLowerCase();
      const requestedEngine = targetPriority ? 'mupdf' : mode === 'target'
        ? (process.env.ZIPDROP_TARGET_PDF_ENGINE || 'mupdf').trim().toLowerCase()
        : levelEngine;

      console.info(JSON.stringify({
        type: 'pdf_compression_start',
        engine: requestedEngine,
        pythonBin,
        script: PDF_COMPRESSOR_SCRIPT,
        mode,
        level,
        targetKb,
        allowGrayscale,
        allowExtreme,
        targetPriority,
        inputBytes: inputBuffer.length,
      }));

      // Forward the PDF engine selection and related flags so the Python
      // subprocess uses the same engine the Node process was started with.
      const gsEnv = {};
      for (const key of [
        'ZIPDROP_PDF_ENGINE',
        'ZIPDROP_PDF_GS_ENABLED',
        'PDF_MUPDF_MAX_WALL_CLOCK_S',
        'PDF_MUPDF_MAX_SEARCH_S',
        'PDF_MUPDF_MIN_VALIDATION_S',
        'PDF_MUPDF_MAX_CANDIDATES',
        'PDF_MUPDF_RENDER_DPI',
        'PDF_MUPDF_CONTENT_AWARE',
      ]) {
        if (process.env[key] !== undefined) {
          gsEnv[key] = process.env[key];
        }
      }
      // Override only the child compressor's selection. This prevents a
      // target request from silently inheriting the global legacy default.
      gsEnv.ZIPDROP_PDF_ENGINE = requestedEngine;
      Object.assign(gsEnv, {
        TMP: workDir, TEMP: workDir, TMPDIR: workDir,
        PDF_MUPDF_CACHE_DIR: process.env.PDF_MUPDF_CACHE_DIR || path.join(os.tmpdir(), 'zipdrop-mupdf-cache'),
      });
      if (targetPriority && allowExtreme) {
        // The raster fallback remains explicit opt-in through the UI consent.
        gsEnv.PDF_MUPDF_CONTENT_AWARE = '1';
      }

      const subprocessStartedAt = process.hrtime.bigint();
      const timeout = Number(process.env.PDF_COMPRESSION_PROCESS_TIMEOUT_MS);
      const result = await runPdfProcess(pythonBin, gsArgs, {
        timeout: Number.isFinite(timeout) && timeout >= 1000 ? Math.min(timeout, 180000) : 75000,
        env: gsEnv,
        signal,
      });
      signal?.throwIfAborted();

      // Parse Python script result
      const lastLine = result.stdout.trim().split('\n').pop();
      let parsed;
      try {
        parsed = JSON.parse(lastLine);
      } catch (e) {
        throw new CompressionError(
          'Invalid response from PDF compressor',
          COMPRESSION_ERROR_CODES.COMPRESSION_FAILED,
          { stdout: result.stdout, stderr: result.stderr }
        );
      }

      if (!parsed.success) {
        const errorCode = parsed.code === 'PASSWORD_PROTECTED' ? COMPRESSION_ERROR_CODES.PASSWORD_PROTECTED :
                         parsed.code === 'CORRUPTED_FILE' ? COMPRESSION_ERROR_CODES.CORRUPTED_FILE :
                         parsed.code === 'MISSING_DEPENDENCY' ? COMPRESSION_ERROR_CODES.MISSING_DEPENDENCY :
                         parsed.code === 'TIMEOUT' ? COMPRESSION_ERROR_CODES.TIMEOUT :
                         COMPRESSION_ERROR_CODES.COMPRESSION_FAILED;
        throw new CompressionError(
          parsed.error || 'PDF compression failed',
          errorCode,
          { details: parsed }
        );
      }

      parsed.timings_ms = {
        ...(parsed.timings_ms || {}),
        backend_subprocess: Number((process.hrtime.bigint() - subprocessStartedAt) / 1000000n),
      };

      const outputBuffer = await this.readOutputBuffer(outputPath);
      const targetBytes = mode === 'target' ? (parsed.target_size_bytes ?? targetKbToBytes(targetKb)) : undefined;
      const targetAchieved = targetBytes === undefined
        ? parsed.target_achieved === true
        : outputBuffer.length <= targetBytes;
      const targetStatus = targetBytes === undefined ? undefined : !targetAchieved
        ? 'not_reached'
        : outputBuffer.length < Math.max(0, targetBytes - 20000)
          ? 'reached_below_window' : 'reached';

      console.info(JSON.stringify({
        type: 'pdf_compression_complete',
        engine: parsed.engine || requestedEngine,
        mode: parsed.mode,
        level: parsed.level,
        status: parsed.status,
        method: parsed.method,
        originalBytes: parsed.original_size,
        reportedOutputBytes: parsed.compressed_size,
        actualOutputBytes: outputBuffer.length,
        bytesSaved: parsed.bytes_saved,
        targetAchieved: parsed.target_achieved === true,
        validation: parsed.validation ? {
          valid: parsed.validation.valid,
          reasons: parsed.validation.reasons,
          summary: parsed.validation.summary,
        } : undefined,
        attempts: parsed.attempts,
        processingTimeMs: parsed.processing_time_ms,
        targetStatus: parsed.target_status,
        timingsMs: parsed.timings_ms,
        candidateCount: Array.isArray(parsed.candidates_tried) ? parsed.candidates_tried.length : 0,
        candidates: (parsed.candidates_tried || []).map((candidate) => ({
          strategy: candidate.strategy,
          success: candidate.success,
          size: candidate.size,
          dpi: candidate.dpi,
          quality: candidate.quality,
          error: candidate.error,
        })),
      }));

      return {
        buffer: outputBuffer,
        stats: {
          originalSize: parsed.original_size,
          compressedSize: outputBuffer.length,
          bytesSaved: parsed.bytes_saved,
          reductionPercent: parsed.reduction_percent,
          pageCount: parsed.page_count,
          level: parsed.level,
          mode: parsed.mode,
          engine: parsed.engine || requestedEngine,
          method: parsed.method,
          smaller: parsed.smaller,
          warning: parsed.warning,
          targetAchieved,
          targetStatus,
          targetSizeBytes: targetBytes,
          targetPriority,
          signedPdf: parsed.analysis?.is_signed === true,
          attempts: parsed.attempts,
          processingTimeMs: parsed.processing_time_ms,
          peakMemoryBytes: parsed.peak_memory_bytes,
          qualityWarning: parsed.quality_warning,
          validation: parsed.validation,
          analysis: parsed.analysis,
          tierUsed: parsed.tier_used,
          selectableTextPreserved: parsed.selectable_text_preserved,
          timingsMs: parsed.timings_ms,
        },
      };
    } finally {
      this.cleanupTempFiles(workDir);
    }
  }
}

module.exports = { PDFCompressor };
