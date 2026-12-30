import { StreamableFile } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { CompanyInstallationsController } from './company-installations.controller.js';

describe('evidence download', () => {
  it('sends the file itself, not the Buffer as JSON', async () => {
    const content = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const service = {
      downloadEvidence: vi.fn().mockResolvedValue({
        content,
        mimeType: 'image/png',
        extension: 'png',
      }),
    };
    vi.stubEnv('NODE_ENV', 'test');
    const controller = new CompanyInstallationsController(
      service as never,
      {} as never,
    );

    const sent = await controller.downloadEvidence(
      'installation',
      'asset',
      { companyId: 'company' } as never,
      { set: vi.fn() } as never,
    );

    expect(sent).toBeInstanceOf(StreamableFile);
    vi.unstubAllEnvs();
  });
});
