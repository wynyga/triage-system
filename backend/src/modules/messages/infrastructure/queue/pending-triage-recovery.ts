import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { RecoverPendingTriage } from '../../application/recover-pending-triage.use-case.js';
import { describeError } from '../../domain/errors.js';

/**
 * On startup, re-queues messages whose triage is still pending (e.g. the process stopped
 * between storing a message and queueing its job, or Redis lost the job).
 * Idempotent thanks to the job id; never blocks startup on failure.
 */
@Injectable()
export class PendingTriageRecovery implements OnApplicationBootstrap {
  private readonly logger = new Logger(PendingTriageRecovery.name);

  constructor(@Inject(RecoverPendingTriage) private readonly recover: RecoverPendingTriage) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const count = await this.recover.execute();
      if (count > 0) {
        this.logger.log(`Re-queued ${count} message(s) with pending triage`);
      }
    } catch (error) {
      this.logger.warn(`Pending triage recovery skipped: ${describeError(error)}`);
    }
  }
}
