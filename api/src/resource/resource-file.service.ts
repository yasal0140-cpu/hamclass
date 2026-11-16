import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  RESOURCE_FILE_STORAGE,
  ResourceFileStorage,
} from './resource-file-storage';
import {
  countPdfPages,
  detectAllowedFileType,
  extensionOf,
  MAX_FILE_SIZE_BYTES,
  validateListingFiles,
  validateZipPolicy,
} from './resource-file-validation';
import {
  createMalwareScanner,
  MalwareScanner,
} from './malware-scanner';

export type SafePreviewFileMeta = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type SafePreviewMeta = {
  title: string;
  pageCount: number | null;
  files: SafePreviewFileMeta[];
};

/** Builds the safe preview metadata shown publicly (never the original file). */
export function buildPreviewMeta(
  resource: { title: string; previewMeta?: unknown },
  files: { fileName: string; mimeType: string; sizeBytes: number; pageCount: number | null }[],
): SafePreviewMeta {
  const pdf = files.find((file) => file.pageCount !== null);
  return {
    title: resource.title,
    pageCount: pdf ? pdf.pageCount : null,
    files: files.map((file) => ({
      fileName: file.fileName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    })),
  };
}

@Injectable()
export class ResourceFileService {
  private readonly scanner: MalwareScanner | null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESOURCE_FILE_STORAGE)
    private readonly storage: ResourceFileStorage,
  ) {
    // Built from env here instead of injecting it: there is no scanner
    // provider, and DI would try (and fail) to resolve the interface token.
    this.scanner = createMalwareScanner();
  }

  /**
   * Uploads one file for a listing the caller owns. The file is validated
   * server-side (extension + magic bytes + size + archive policy), stored
   * privately, quarantined, scanned, and only then marked CLEAN or REJECTED.
   */
  async upload(
    resourceId: string,
    uploaderId: string,
    file: { buffer: Buffer; fileName: string; mimeType: string },
  ) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: { files: { select: { fileName: true, sizeBytes: true, status: true } } },
    });
    if (!resource || resource.deletedAt) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.sellerId !== uploaderId) {
      throw new ForbiddenException('Only the seller can upload files');
    }
    if (!['draft', 'rejected'].includes(resource.status)) {
      throw new BadRequestException(
        'Files can only be uploaded while the listing is a draft or rejected',
      );
    }

    if (file.buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('File exceeds the 20 MB per-file limit');
    }
    const detected = detectAllowedFileType(file.buffer, file.fileName);
    if (detected.type === 'zip') {
      validateZipPolicy(file.buffer);
    }

    validateListingFiles(
      resource.files
        .filter((existing) => existing.status !== 'rejected')
        .map((existing) => ({
          fileName: existing.fileName,
          sizeBytes: existing.sizeBytes,
        })),
      { fileName: file.fileName, sizeBytes: file.buffer.length },
    );

    const safeName = file.fileName.replace(/\\/g, '/').split('/').pop() || 'file';
    const storageKey = `resources/${resourceId}/${uuidv4()}${extensionOf(safeName)}`;
    await this.storage.put(storageKey, file.buffer, detected.mime);

    const created = await this.prisma.resourceFile.create({
      data: {
        resourceId,
        uploaderId,
        storageKey,
        fileName: safeName,
        mimeType: detected.mime,
        sizeBytes: file.buffer.length,
        checksumSha256: createHash('sha256').update(file.buffer).digest('hex'),
        pageCount: countPdfPages(file.buffer),
        status: 'quarantined',
      },
    });

    return this.scanAndSettle(created.id, {
      buffer: file.buffer,
      fileName: safeName,
      mimeType: detected.mime,
    });
  }

  /** Runs the configured malware scanner and records the verdict. */
  async scanAndSettle(fileId: string, input: { buffer: Buffer; fileName: string; mimeType: string }) {
    // Fail closed: when scanning is disabled the file stays quarantined and is
    // therefore never deliverable, unless tests explicitly mark it clean.
    if (!this.scanner) {
      return this.prisma.resourceFile.findUnique({ where: { id: fileId } });
    }
    const verdict = await this.scanner.scan(input);
    const updated = await this.prisma.resourceFile.update({
      where: { id: fileId },
      data: {
        status: verdict.clean ? 'clean' : 'rejected',
        scanVendor: this.scanner.vendor,
        scanReason: verdict.clean ? null : verdict.reason ?? 'scanner_flagged',
      },
    });
    await this.refreshPreviewMeta(updated.resourceId);
    return updated;
  }

  /** Rebuilds the safe preview metadata for a listing from its CLEAN files. */
  async refreshPreviewMeta(resourceId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        files: {
          where: { status: 'clean' },
          select: {
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            pageCount: true,
          },
        },
      },
    });
    if (!resource) {
      return;
    }
    const preview = buildPreviewMeta(resource, resource.files);
    await this.prisma.resource.update({
      where: { id: resourceId },
      data: { previewMeta: preview },
    });
  }

  async getPrivateFile(storageKey: string): Promise<Buffer | null> {
    return this.storage.get(storageKey);
  }

  /** Files eligible for delivery: only CLEAN files of the listing. */
  async getCleanFiles(resourceId: string) {
    return this.prisma.resourceFile.findMany({
      where: { resourceId, status: 'clean' },
      orderBy: { createdAt: 'asc' },
    });
  }
}
