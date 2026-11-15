import ResourceController from './resource.controller';

describe('ResourceController download route (phase 12 item 8)', () => {
  const resourceService = {
    downloadByToken: jest.fn(),
  };
  const fileService = {};
  const controller = new ResourceController(
    resourceService as any,
    fileService as any,
  );

  it('serves the file with safe content-disposition and security headers', async () => {
    resourceService.downloadByToken.mockResolvedValue({
      buffer: Buffer.from('%PDF-1.4'),
      fileName: 'جزوه/حسابان.pdf',
      mimeType: 'application/pdf',
    });
    const response = {
      set: jest.fn(),
      send: jest.fn(),
    };

    await controller.downloadByToken('tok', { user: { id: 'buyer-1' } }, response);

    const headers = response.set.mock.calls[0][0] as Record<string, string>;
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Cache-Control']).toBe('private, no-store');
    expect(headers['Content-Type']).toBe('application/pdf');
    // attachment disposition; the filename is percent-encoded so no raw
    // CR/LF/quote/backslash can appear inside the header value
    expect(headers['Content-Disposition']).toContain('attachment');
    expect(headers['Content-Disposition']).toMatch(
      /^attachment; filename="[A-Za-z0-9%._-]+"; filename\*=UTF-8''[A-Za-z0-9%._-]+$/,
    );
    expect(response.send).toHaveBeenCalledWith(Buffer.from('%PDF-1.4'));
    expect(resourceService.downloadByToken).toHaveBeenCalledWith(
      'tok',
      'buyer-1',
    );
  });

  it('falls back to application/octet-stream when the mime type is missing', async () => {
    resourceService.downloadByToken.mockResolvedValue({
      buffer: Buffer.from('x'),
      fileName: 'file.bin',
      mimeType: null,
    });
    const response = { set: jest.fn(), send: jest.fn() };

    await controller.downloadByToken('tok', { user: undefined }, response);

    const headers = response.set.mock.calls[0][0] as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/octet-stream');
    expect(resourceService.downloadByToken).toHaveBeenCalledWith('tok', undefined);
  });
});
