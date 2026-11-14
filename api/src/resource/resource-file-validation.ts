import { BadRequestException } from '@nestjs/common';

/**
 * Phase 12 server-side file validation for digital resource listings.
 *
 * Rules:
 *  - allowed types are checked by magic bytes, never by extension or MIME alone
 *  - max 5 files, 20 MB per file, 50 MB total per listing
 *  - ZIP archives: max 500 entries, 200 MB uncompressed total, no nested
 *    archives, no path traversal, no executables inside the archive
 */

export const MAX_FILES_PER_LISTING = 5;
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_TOTAL_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_ZIP_ENTRIES = 500;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 200 * 1024 * 1024; // 200 MB

export const ALLOWED_EXTENSIONS = [
  '.pdf', '.docx', '.pptx', '.xlsx', '.zip',
  '.jpg', '.jpeg', '.png', '.webp',
] as const;

const EXECUTABLE_ARCHIVE_EXTENSIONS = [
  '.exe', '.dll', '.msi', '.com', '.scr', '.bat', '.cmd', '.ps1',
  '.vbs', '.js', '.jar', '.sh', '.docm', '.xlsm', '.pptm',
];

const NESTED_ARCHIVE_EXTENSIONS = ['.zip', '.rar', '.7z', '.tar', '.gz'];

export type AllowedType =
  | 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'zip' | 'jpeg' | 'png' | 'webp';

const MAGIC: { type: AllowedType; mime: string; extensions: string[]; test: (b: Buffer) => boolean }[] = [
  {
    type: 'pdf',
    mime: 'application/pdf',
    extensions: ['.pdf'],
    test: (b) => b.slice(0, 5).toString('ascii') === '%PDF-',
  },
  {
    type: 'zip',
    mime: 'application/zip',
    extensions: ['.zip'],
    test: (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07),
  },
  {
    type: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extensions: ['.docx'],
    test: (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07),
  },
  {
    type: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extensions: ['.pptx'],
    test: (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07),
  },
  {
    type: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extensions: ['.xlsx'],
    test: (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07),
  },
  {
    type: 'jpeg',
    mime: 'image/jpeg',
    extensions: ['.jpg', '.jpeg'],
    test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    type: 'png',
    mime: 'image/png',
    extensions: ['.png'],
    test: (b) => b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  {
    type: 'webp',
    mime: 'image/webp',
    extensions: ['.webp'],
    test: (b) =>
      b.length >= 12 &&
      b.slice(0, 4).toString('ascii') === 'RIFF' &&
      b.slice(8, 12).toString('ascii') === 'WEBP',
  },
];

export function extensionOf(fileName: string): string {
  const index = fileName.toLowerCase().lastIndexOf('.');
  return index === -1 ? '' : fileName.toLowerCase().slice(index);
}

/**
 * Detects the real file type from magic bytes. Throws when the content does
 * not match any allowed type or when the extension does not agree with the
 * detected content type.
 */
export function detectAllowedFileType(
  buffer: Buffer,
  fileName: string,
): { type: AllowedType; mime: string } {
  const extension = extensionOf(fileName);
  if (!ALLOWED_EXTENSIONS.includes(extension as (typeof ALLOWED_EXTENSIONS)[number])) {
    throw new BadRequestException(
      `File type ${extension || '(none)'} is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`,
    );
  }
  const match = MAGIC.find((candidate) => candidate.test(buffer));
  if (!match) {
    throw new BadRequestException(
      'File content does not match any allowed file type (checked by magic bytes)',
    );
  }
  if (!match.extensions.includes(extension)) {
    throw new BadRequestException(
      'File extension does not match the actual file content',
    );
  }
  return { type: match.type, mime: match.mime };
}

export type ZipEntry = {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
};

/**
 * Minimal ZIP central-directory reader. Reads the End Of Central Directory
 * record and the central directory entries without decompressing anything.
 * Returns null for anything that is not a readable ZIP.
 */
export function readZipCentralDirectory(buffer: Buffer): ZipEntry[] | null {
  // Locate the EOCD signature 0x06054b50 scanning backwards (it can be
  // followed by a comment of up to 65535 bytes).
  let eocd = -1;
  const minStart = Math.max(0, buffer.length - 65535 - 22);
  for (let i = buffer.length - 22; i >= minStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return null;

  const entryCount = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      return null;
    }
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const name = buffer.slice(offset + 46, offset + 46 + nameLength).toString('utf8');
    entries.push({ name, compressedSize, uncompressedSize });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Enforces the archive policy; throws a BadRequestException on any violation. */
export function validateZipPolicy(buffer: Buffer): void {
  const entries = readZipCentralDirectory(buffer);
  if (!entries) {
    throw new BadRequestException('ZIP archive could not be read');
  }
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new BadRequestException(
      `ZIP archive has too many entries (max ${MAX_ZIP_ENTRIES})`,
    );
  }
  let totalUncompressed = 0;
  for (const entry of entries) {
    totalUncompressed += entry.uncompressedSize;
    const lowerName = entry.name.toLowerCase();
    if (
      lowerName.includes('..') ||
      entry.name.startsWith('/') ||
      entry.name.startsWith('\\') ||
      /^[a-z]:[\\/]/i.test(entry.name)
    ) {
      throw new BadRequestException('ZIP archive contains a path traversal entry');
    }
    const extension = extensionOf(entry.name);
    if (NESTED_ARCHIVE_EXTENSIONS.includes(extension)) {
      throw new BadRequestException('ZIP archive contains a nested archive');
    }
    if (EXECUTABLE_ARCHIVE_EXTENSIONS.includes(extension)) {
      throw new BadRequestException(
        `ZIP archive contains a blocked file type (${extension})`,
      );
    }
  }
  if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
    throw new BadRequestException(
      'ZIP archive uncompressed size exceeds the limit',
    );
  }
}

export type PendingFile = { fileName: string; sizeBytes: number };

/** Listing-level validation: file count and per-listing total size. */
export function validateListingFiles(
  existingFiles: PendingFile[],
  newFile: PendingFile,
): void {
  if (existingFiles.length >= MAX_FILES_PER_LISTING) {
    throw new BadRequestException(
      `A listing can have at most ${MAX_FILES_PER_LISTING} files`,
    );
  }
  const total =
    existingFiles.reduce((sum, file) => sum + file.sizeBytes, 0) +
    newFile.sizeBytes;
  if (total > MAX_TOTAL_SIZE_BYTES) {
    throw new BadRequestException('Total file size exceeds 50 MB per listing');
  }
}

/** Cheap PDF page count used for safe preview metadata only. */
export function countPdfPages(buffer: Buffer): number | null {
  if (buffer.slice(0, 5).toString('ascii') !== '%PDF-') {
    return null;
  }
  const matches = buffer.toString('latin1').match(/\/Type\s*\/Page[^s]/g);
  return matches && matches.length > 0 ? matches.length : null;
}

/** Sanitizes a file name for the Content-Disposition attachment header. */
export function sanitizeFileName(fileName: string): string {
  return (
    fileName
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f"\\/]/g, '_')
      .replace(/^\.+/, '')
      .replace(/^[._ ]+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150) || 'download'
  );
}
