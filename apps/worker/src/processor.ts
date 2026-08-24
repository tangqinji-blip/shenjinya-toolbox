import type {
  ConversionJob,
  PrismaClient,
  StoredFile,
} from '@prisma/client';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createReadStream, promises as fs } from 'node:fs';
import { basename, extname, join, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

type JobWithFiles = ConversionJob & {
  inputs: Array<{ sortOrder: number; file: StoredFile }>;
};

interface ProducedFile {
  path: string;
  originalName: string;
  kind: 'PDF' | 'DOCX' | 'PNG';
  mimeType: string;
}

export class ConversionProcessor {
  private readonly root = resolve(process.env.TOOLBOX_DATA_DIR || '../../data');
  private readonly timeout = Number(process.env.CONVERSION_TIMEOUT_MS || 180_000);

  constructor(private readonly prisma: PrismaClient) {}

  async process(jobId: string, finalAttempt: boolean): Promise<void> {
    const now = new Date();
    const claimed = await this.prisma.conversionJob.updateMany({
      where: { id: jobId, status: 'QUEUED', expiresAt: { gt: now } },
      data: {
        status: 'PROCESSING',
        progress: 5,
        startedAt: now,
        finishedAt: null,
        errorCode: null,
        errorMessage: null,
      },
    });
    if (claimed.count !== 1) {
      await this.prisma.conversionJob.updateMany({
        where: {
          id: jobId,
          expiresAt: { lte: now },
          status: { in: ['QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED'] },
        },
        data: { status: 'EXPIRED' },
      });
      return;
    }

    const job = await this.prisma.conversionJob.findUnique({
      where: { id: jobId },
      include: {
        inputs: { include: { file: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!job) throw new Error('Conversion job not found');

    const workDirectory = this.resolveWithinRoot('work', job.id);
    try {
      await fs.rm(workDirectory, { recursive: true, force: true });
      await fs.mkdir(workDirectory, { recursive: true });
      await this.clearExistingOutputs(job.id);
      const inputs = job.inputs.map((input) => ({
        ...input.file,
        path: this.resolveObjectKey(input.file.objectKey),
      }));
      const produced = await this.convert(job, inputs, workDirectory);
      await this.prisma.conversionJob.updateMany({
        where: { id: job.id, status: 'PROCESSING' },
        data: { progress: 85 },
      });
      await this.persistOutputs(job, produced);
      const completed = await this.prisma.conversionJob.updateMany({
        where: { id: job.id, status: 'PROCESSING' },
        data: {
          status: 'SUCCEEDED',
          progress: 100,
          finishedAt: new Date(),
        },
      });
      if (completed.count !== 1) {
        await this.clearExistingOutputs(job.id);
        throw new Error('Conversion job lost its processing state');
      }
    } catch (error) {
      const message = this.safeErrorMessage(error);
      await this.clearExistingOutputs(job.id).catch(() => undefined);
      if (finalAttempt) {
        await this.prisma.conversionJob.updateMany({
          where: { id: job.id, status: 'PROCESSING' },
          data: {
            status: 'FAILED',
            errorCode: 'CONVERSION_FAILED',
            errorMessage: message,
            finishedAt: new Date(),
          },
        });
      } else {
        await this.prisma.conversionJob.updateMany({
          where: { id: job.id, status: 'PROCESSING' },
          data: {
            status: 'QUEUED',
            progress: 0,
            startedAt: null,
            finishedAt: null,
            errorCode: null,
            errorMessage: null,
          },
        });
      }
      throw error;
    } finally {
      await fs.rm(workDirectory, { recursive: true, force: true });
    }
  }

  private async convert(
    job: JobWithFiles,
    inputs: Array<StoredFile & { path: string }>,
    workDirectory: string,
  ): Promise<ProducedFile[]> {
    switch (job.type) {
      case 'WORD_TO_PDF':
        await this.preflightDocx(inputs[0]);
        return [
          await this.runOfficeConversion(
            inputs[0],
            workDirectory,
            'pdf',
            'PDF',
            'application/pdf',
          ),
        ];
      case 'PDF_TO_WORD':
        await this.preflightPdf(inputs[0]);
        return [
          await this.runOfficeConversion(
            inputs[0],
            workDirectory,
            'docx',
            'DOCX',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'writer_pdf_import',
          ),
        ];
      case 'PDF_TO_IMAGES':
        return this.pdfToImages(inputs[0], workDirectory);
      case 'IMAGES_TO_PDF':
        return [await this.imagesToPdf(job.id, inputs, workDirectory)];
      default:
        throw new Error('Unsupported conversion type');
    }
  }

  private async runOfficeConversion(
    input: StoredFile & { path: string },
    workDirectory: string,
    extension: 'pdf' | 'docx',
    kind: 'PDF' | 'DOCX',
    mimeType: string,
    inputFilter?: string,
  ): Promise<ProducedFile> {
    await this.runCommand(process.env.SOFFICE_BIN || 'soffice', [
      `-env:UserInstallation=${pathToFileURL(join(workDirectory, 'lo-profile')).href}`,
      '--headless',
      ...(inputFilter ? [`--infilter=${inputFilter}`] : []),
      '--convert-to',
      extension === 'docx' ? 'docx:Office Open XML Text' : extension,
      '--outdir',
      workDirectory,
      input.path,
    ]);
    const generated = (await fs.readdir(workDirectory)).find(
      (name) => extname(name).toLowerCase() === `.${extension}`,
    );
    if (!generated) throw new Error('Conversion engine produced no output');
    return {
      path: join(workDirectory, generated),
      originalName: `${parse(input.originalName).name}.${extension}`,
      kind,
      mimeType,
    };
  }

  private async pdfToImages(
    input: StoredFile & { path: string },
    workDirectory: string,
  ): Promise<ProducedFile[]> {
    const pageCount = await this.preflightPdf(input);
    const pages: string[] = [];
    let totalBytes = 0;
    const maximumOutputBytes = Number(
      process.env.MAX_OUTPUT_BYTES || 100 * 1024 * 1024,
    );
    for (let page = 1; page <= pageCount; page += 1) {
      const name = `page-${page}.png`;
      const prefix = join(workDirectory, `page-${page}`);
      await this.runCommand(process.env.PDFTOPPM_BIN || 'pdftoppm', [
        '-png',
        '-r',
        '144',
        '-f',
        String(page),
        '-l',
        String(page),
        '-singlefile',
        input.path,
        prefix,
      ]);
      const path = join(workDirectory, name);
      totalBytes += (await fs.stat(path)).size;
      if (totalBytes > maximumOutputBytes) {
        throw new Error('Conversion output exceeds the configured size limit');
      }
      pages.push(name);
    }
    const baseName = parse(input.originalName).name;
    return pages.map((name, index) => ({
      path: join(workDirectory, name),
      originalName: `${baseName}-${index + 1}.png`,
      kind: 'PNG',
      mimeType: 'image/png',
    }));
  }

  private async imagesToPdf(
    jobId: string,
    inputs: Array<StoredFile & { path: string }>,
    workDirectory: string,
  ): Promise<ProducedFile> {
    const document = await PDFDocument.create();
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 24;

    for (const [index, input] of inputs.entries()) {
      await this.preflightImage(input.path);
      let bytes = await fs.readFile(input.path);
      let image;
      if (input.kind === 'JPEG') image = await document.embedJpg(bytes);
      else {
        if (input.kind === 'WEBP') {
          bytes = await sharp(bytes).png().toBuffer();
        }
        image = await document.embedPng(bytes);
      }
      const scale = Math.min(
        (pageWidth - margin * 2) / image.width,
        (pageHeight - margin * 2) / image.height,
        1,
      );
      const width = image.width * scale;
      const height = image.height * scale;
      const page = document.addPage([pageWidth, pageHeight]);
      page.drawImage(image, {
        x: (pageWidth - width) / 2,
        y: (pageHeight - height) / 2,
        width,
        height,
      });
      await this.prisma.conversionJob.update({
        where: { id: jobId },
        data: { progress: Math.round(10 + ((index + 1) / inputs.length) * 65) },
      });
    }
    const outputPath = join(workDirectory, 'converted.pdf');
    await fs.writeFile(outputPath, await document.save());
    return {
      path: outputPath,
      originalName: 'images.pdf',
      kind: 'PDF',
      mimeType: 'application/pdf',
    };
  }

  private async persistOutputs(
    job: JobWithFiles,
    outputs: ProducedFile[],
  ): Promise<void> {
    const outputStats = await Promise.all(outputs.map((output) => fs.stat(output.path)));
    const totalBytes = outputStats.reduce((total, stat) => total + stat.size, 0);
    if (totalBytes > Number(process.env.MAX_OUTPUT_BYTES || 100 * 1024 * 1024)) {
      throw new Error('Conversion output exceeds the configured size limit');
    }
    for (const output of outputs) {
      const id = randomUUID();
      const extension = extname(output.originalName).toLowerCase();
      const objectKey = ['output', job.userId, job.id, `${id}${extension}`].join(
        '/',
      );
      const destination = this.resolveObjectKey(objectKey);
      await fs.mkdir(resolve(destination, '..'), { recursive: true });
      await fs.copyFile(output.path, destination);
      const stat = await fs.stat(destination);
      const sha256 = await this.hashFile(destination);
      try {
        await this.prisma.storedFile.create({
          data: {
            id,
            userId: job.userId,
            objectKey,
            originalName: basename(output.originalName).slice(0, 255),
            kind: output.kind,
            mimeType: output.mimeType,
            size: BigInt(stat.size),
            sha256,
            purpose: 'OUTPUT',
            expiresAt: job.expiresAt,
            outputJobId: job.id,
          },
        });
      } catch (error) {
        await fs.unlink(destination).catch(() => undefined);
        throw error;
      }
    }
  }

  private async clearExistingOutputs(jobId: string): Promise<void> {
    const outputs = await this.prisma.storedFile.findMany({
      where: { outputJobId: jobId },
    });
    for (const output of outputs) {
      const path = this.resolveObjectKey(output.objectKey);
      await fs.unlink(path).catch(() => undefined);
    }
    if (outputs.length) {
      await this.prisma.storedFile.deleteMany({
        where: { id: { in: outputs.map((output) => output.id) } },
      });
    }
  }

  private async runCommand(command: string, args: string[]): Promise<void> {
    await this.runCommandCapture(command, args);
  }

  private async runCommandCapture(command: string, args: string[]): Promise<string> {
    const result = await execFileAsync(command, args, {
      timeout: this.timeout,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, LC_ALL: 'C' },
    });
    return result.stdout;
  }

  private async preflightPdf(input: StoredFile & { path: string }): Promise<number> {
    const output = await this.runCommandCapture(
      process.env.PDFINFO_BIN || 'pdfinfo',
      [input.path],
    );
    const pageCount = Number(/^Pages:\s+(\d+)\s*$/im.exec(output)?.[1]);
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      throw new Error('PDF metadata contains no valid page count');
    }
    if (pageCount > Number(process.env.MAX_PDF_PAGES || 100)) {
      throw new Error('PDF page count exceeds the configured limit');
    }
    return pageCount;
  }

  private async preflightImage(path: string): Promise<void> {
    const maximumPixels = Number(process.env.MAX_IMAGE_PIXELS || 40_000_000);
    const metadata = await sharp(path, { limitInputPixels: maximumPixels }).metadata();
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > maximumPixels) {
      throw new Error('Image dimensions exceed the configured limit');
    }
  }

  private async preflightDocx(input: StoredFile & { path: string }): Promise<void> {
    const command = process.env.ZIPINFO_BIN || 'zipinfo';
    const entries = (await this.runCommandCapture(command, ['-1', input.path]))
      .split(/\r?\n/)
      .filter(Boolean);
    if (!entries.includes('[Content_Types].xml') || !entries.includes('word/document.xml')) {
      throw new Error('DOCX archive is missing required document entries');
    }
    const summary = await this.runCommandCapture(command, ['-t', input.path]);
    const sizeMatch = /(\d+) bytes uncompressed, (\d+) bytes compressed/i.exec(summary);
    if (!sizeMatch) throw new Error('DOCX archive size could not be verified');
    const uncompressedBytes = Number(sizeMatch[1]);
    const compressedBytes = Number(sizeMatch[2]);
    const maximumBytes = Number(
      process.env.MAX_DOCX_UNCOMPRESSED_BYTES || 200 * 1024 * 1024,
    );
    const maximumRatio = Number(process.env.MAX_DOCX_COMPRESSION_RATIO || 100);
    if (
      uncompressedBytes > maximumBytes ||
      (compressedBytes > 0 && uncompressedBytes / compressedBytes > maximumRatio)
    ) {
      throw new Error('DOCX archive exceeds the configured expansion limit');
    }
  }

  private resolveObjectKey(objectKey: string): string {
    const path = resolve(this.root, objectKey);
    if (!path.startsWith(`${this.root}${sep}`)) {
      throw new Error('Stored object path escaped the data directory');
    }
    return path;
  }

  private resolveWithinRoot(...segments: string[]): string {
    return this.resolveObjectKey(segments.join('/'));
  }

  private async hashFile(path: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex');
  }

  private safeErrorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : 'Unknown conversion error';
    return message.replaceAll(this.root, '[data]').slice(0, 500);
  }
}
