import {
  Body,
  Controller,
  Header,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';

import { EstimatesService } from './estimates.service.js';
import { EstimatorInputsSchema } from './estimator-inputs.schema.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';

/** Public unsaved preview for the supported scenarios; no identity, no persistence. */
@Controller('estimates')
export class EstimatesController {
  constructor(private readonly estimates: EstimatesService) {}

  @Post('preview')
  @Header('Cache-Control', 'no-store')
  async previewEstimate(
    @Body({ schema: EstimatorInputsSchema }) body: EstimatorInputs,
  ) {
    const config = await this.estimates.latestPublishedConfig(
      body.connectionScheme,
    );
    if (!config) throw new ServiceUnavailableException();
    try {
      return this.estimates.buildPreview(body, config);
    } catch {
      // A published configuration may be incomplete; do not expose its details.
      throw new ServiceUnavailableException();
    }
  }
}
