/**
 * PDF Compressor
 * Uses pikepdf and qpdf for PDF optimization
 */

const fs = require('fs');
const path = require('path');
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

  async compress({ inputBuffer, inputFormat, options = {} }) {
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

    const inputPath = this.generateTempPath('pdf');
    const outputPath = this.generateTempPath('pdf');

    try {
      fs.writeFileSync(inputPath, inputBuffer);

      await this.checkPDFCompressorToolingCached();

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

      const requestedEngine = (process.env.ZIPDROP_PDF_ENGINE || 'legacy').trim().toLowerCase();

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

      const subprocessStartedAt = process.hrtime.bigint();
      const result = await this.runCommand(pythonBin, gsArgs, {
        timeout: 180000,
        env: gsEnv,
      });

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
          compressedSize: parsed.compressed_size,
          bytesSaved: parsed.bytes_saved,
          reductionPercent: parsed.reduction_percent,
          pageCount: parsed.page_count,
          level: parsed.level,
          mode: parsed.mode,
          engine: parsed.engine || requestedEngine,
          method: parsed.method,
          smaller: parsed.smaller,
          warning: parsed.warning,
          targetAchieved: parsed.target_achieved === true,
          targetStatus: parsed.target_status,
          targetSizeBytes: parsed.target_size_bytes,
          attempts: parsed.attempts,
          processingTimeMs: parsed.processing_time_ms,
          qualityWarning: parsed.quality_warning,
          validation: parsed.validation,
          analysis: parsed.analysis,
          tierUsed: parsed.tier_used,
          selectableTextPreserved: parsed.selectable_text_preserved,
          timingsMs: parsed.timings_ms,
        },
      };
    } finally {
      this.cleanupTempFiles(inputPath, outputPath);
    }
  }
}

module.exports = { PDFCompressor };
