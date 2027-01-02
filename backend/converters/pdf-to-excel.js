/**
 * PDF to Excel Converter
 * Uses pdfplumber (Python) for table extraction and openpyxl for XLSX generation
 */

const fs = require('fs');
const path = require('path');
const { BaseConverter } = require('./base');
const { ConversionError, ERROR_CODES } = require('./types');

const PDF_TO_EXCEL_SCRIPT = path.join(__dirname, 'pdf_to_excel.py');

const PDF_SIGNATURES = [
  { offset: 0, bytes: [0x25, 0x50, 0x44, 0x46, 0x2D], format: 'pdf' }, // %PDF-
];

function pythonResult(output) {
  for (const line of String(output || '').trim().split(/\r?\n/).reverse()) {
    try {
      const value = JSON.parse(line);
      if (typeof value.success === 'boolean') return value;
    } catch { /* Python/library diagnostics are not protocol messages. */ }
  }
  return null;
}

function conversionFailure(result) {
  const code = result.code || ERROR_CODES.CONVERSION_FAILED;
  const error = new ConversionError(result.error || 'PDF table extraction failed', code);
  error.status = [ERROR_CODES.OCR_REQUIRED, 'NO_TABLES_FOUND', 'TABLE_STRUCTURE_UNCLEAR', ERROR_CODES.PASSWORD_PROTECTED].includes(code)
    ? 422 : code === ERROR_CODES.INVALID_INPUT ? 400 : 500;
  return error;
}

class PdfToExcelConverter extends BaseConverter {
  constructor() {
    super();
    this.maxFileSize = this.getMaxFileSize('pdf');
  }

  async convert({ inputBuffer, outputFormat, options = {} }) {
    this.validateFileSize(inputBuffer, this.maxFileSize);

    const detectedFormat = this.validateFileSignature(inputBuffer, PDF_SIGNATURES);
    if (!detectedFormat) {
      throw new ConversionError(
        'File is not a valid PDF',
        ERROR_CODES.INVALID_INPUT
      );
    }

    const inputPath = this.generateTempPath('pdf');
    const outputPath = this.generateTempPath('xlsx');

    try {
      fs.writeFileSync(inputPath, inputBuffer);

      // Check if Python environment and dependencies are available
      await this.checkPdfExcelTooling();

      const pythonBin = this.getPythonBin();
      let execution;
      try {
        execution = await this.runCommand(pythonBin, [PDF_TO_EXCEL_SCRIPT, inputPath, outputPath], {
          timeout: 300000, // Preserve the existing managed subprocess deadline.
        });
      } catch (error) {
        const result = pythonResult(error.details?.stderr);
        if (result?.success === false) throw conversionFailure(result);
        throw error; // Preserve cancellation, timeout and worker errors.
      }
      const result = pythonResult(execution.stdout);
      if (!result || !result.success) {
        throw conversionFailure(result || { error: 'PDF table extraction returned an invalid response' });
      }

      const outputBuffer = await this.readOutputBuffer(outputPath);
      return outputBuffer;
    } finally {
      this.cleanupTempFiles(inputPath, outputPath);
    }
  }

  async checkPdfExcelTooling() {
    const pythonBin = this.getPythonBin();
    try {
      const result = await this.runCommand(pythonBin, [PDF_TO_EXCEL_SCRIPT, '--check'], {
        timeout: 30000,
      });

      const lastLine = result.stdout.trim().split('\n').pop();
      const parsed = JSON.parse(lastLine);

      if (!parsed.success) {
        throw new ConversionError(
          `PDF to Excel dependencies not available: ${parsed.error}`,
          ERROR_CODES.MISSING_DEPENDENCY,
          { details: parsed }
        );
      }
    } catch (err) {
      if (err instanceof ConversionError) throw err;
      throw new ConversionError(
        'PDF to Excel conversion service unavailable',
        ERROR_CODES.MISSING_DEPENDENCY,
        { originalError: err.message }
      );
    }
  }

  getSupportedOptions() {
    return [];
  }
}

module.exports = { PdfToExcelConverter };
