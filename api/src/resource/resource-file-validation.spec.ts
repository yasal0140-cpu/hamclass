import { BadRequestException } from '@nestjs/common';
import {
  countPdfPages,
  detectAllowedFileType,
  readZipCentralDirectory,
  sanitizeFileName,
  validateListingFiles,
  validateZipPolicy,
} from './resource-file-validation';

/** Builds a synthetic ZIP whose central directory claims the given entries. */
function buildZip(entries: { name: string; uncompressedSize?: number }[]): Buffer {
  const centralChunks: Buffer[] = [];
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(entry.uncompressedSize ?? 10, 24);
    header.writeUInt32LE(entry.uncompressedSize ?? 10, 20);
    centralChunks.push(header, name);
  }
  const central = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(0, 16);
  return Buffer.concat([central, eocd]);
}

const cleanPdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', 'latin1');

describe('resource file validation', () => {
  describe('magic bytes', () => {
    it('accepts a real PDF by magic bytes', () => {
      expect(detectAllowedFileType(cleanPdf, 'notes.pdf')).toMatchObject({
        type: 'pdf',
        mime: 'application/pdf',
      });
    });

    it('rejects disallowed extensions', () => {
      expect(() => detectAllowedFileType(cleanPdf, 'notes.exe')).toThrow(BadRequestException);
      expect(() => detectAllowedFileType(cleanPdf, 'notes')).toThrow(BadRequestException);
      expect(() => detectAllowedFileType(cleanPdf, 'macro.docm')).toThrow(BadRequestException);
    });

    it('rejects content that does not match any allowed type', () => {
      const html = Buffer.from('<script>alert(1)</script>', 'latin1');
      expect(() => detectAllowedFileType(html, 'evil.pdf')).toThrow(
        'File content does not match any allowed file type',
      );
    });

    it('rejects a spoofed extension that disagrees with the content', () => {
      const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.alloc(8),
      ]);
      expect(() => detectAllowedFileType(png, 'report.pdf')).toThrow(
        'File extension does not match the actual file content',
      );
    });

    it('rejects legacy OLE2 documents renamed to .docx', () => {
      const ole = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(16)]);
      expect(() => detectAllowedFileType(ole, 'doc.docx')).toThrow(
        'File content does not match any allowed file type',
      );
    });
  });

  describe('zip policy', () => {
    it('accepts a compliant archive', () => {
      const zip = buildZip([
        { name: 'notes/chapter1.txt' },
        { name: 'notes/chapter2.txt' },
      ]);
      expect(readZipCentralDirectory(zip)).toHaveLength(2);
      expect(() => validateZipPolicy(zip)).not.toThrow();
    });

    it('rejects path traversal entries', () => {
      expect(() =>
        validateZipPolicy(buildZip([{ name: '../outside.txt' }])),
      ).toThrow('path traversal');
      expect(() =>
        validateZipPolicy(buildZip([{ name: 'C:/windows/system32/evil.exe' }])),
      ).toThrow('path traversal');
    });

    it('rejects nested archives', () => {
      expect(() =>
        validateZipPolicy(buildZip([{ name: 'inner.zip' }])),
      ).toThrow('nested archive');
      expect(() =>
        validateZipPolicy(buildZip([{ name: 'inner.7z' }])),
      ).toThrow('nested archive');
    });

    it('rejects executables inside the archive', () => {
      expect(() =>
        validateZipPolicy(buildZip([{ name: 'setup.exe' }])),
      ).toThrow('blocked file type');
      expect(() =>
        validateZipPolicy(buildZip([{ name: 'macros.docm' }])),
      ).toThrow('blocked file type');
    });

    it('rejects zip bombs by entry count and uncompressed size', () => {
      const many = Array.from({ length: 501 }, (_, i) => ({ name: `f${i}.txt` }));
      expect(() => validateZipPolicy(buildZip(many))).toThrow('too many entries');

      expect(() =>
        validateZipPolicy(
          buildZip([{ name: 'big.txt', uncompressedSize: 201 * 1024 * 1024 }]),
        ),
      ).toThrow('uncompressed size exceeds the limit');
    });

    it('rejects buffers that are not readable archives', () => {
      expect(() => validateZipPolicy(Buffer.from('not a zip'))).toThrow(
        'could not be read',
      );
    });
  });

  describe('listing-level limits', () => {
    it('enforces the max file count', () => {
      const existing = Array.from({ length: 5 }, (_, i) => ({
        fileName: `f${i}.pdf`,
        sizeBytes: 10,
      }));
      expect(() =>
        validateListingFiles(existing, { fileName: 'f6.pdf', sizeBytes: 10 }),
      ).toThrow('at most 5 files');
    });

    it('enforces the total per-listing size', () => {
      const existing = [
        { fileName: 'a.pdf', sizeBytes: 40 * 1024 * 1024 },
      ];
      expect(() =>
        validateListingFiles(existing, {
          fileName: 'b.pdf',
          sizeBytes: 11 * 1024 * 1024,
        }),
      ).toThrow('Total file size');
    });
  });

  describe('pdf page count and filename sanitization', () => {
    it('counts PDF pages cheaply', () => {
      const pdf = Buffer.from(
        '%PDF-1.4\n<</Type/Page/Parent 2 0 R>> <</Type/Page/Parent 2 0 R>>',
        'latin1',
      );
      expect(countPdfPages(pdf)).toBe(2);
      expect(countPdfPages(Buffer.from('PK\x03\x04'))).toBeNull();
    });

    it('sanitizes unsafe file names for Content-Disposition', () => {
      expect(sanitizeFileName('..\\"; evil.pdf')).toBe('; evil.pdf');
      expect(sanitizeFileName('\nsummary.pdf')).toBe('summary.pdf');
      expect(sanitizeFileName('')).toBe('download');
    });
  });
});
