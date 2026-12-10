import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { RecoverPendingWork } from '../../application/recover-pending-work.use-case.js';
import { describeError } from '../../domain/errors.js';

/**
 * On startup, re-queues unfinished triage and escalation syncs (see `RecoverPendingWork`).
 * Never blocks startup on failure.
 */
@Injectable()
export class PendingWorkRecovery implements OnApplicationBootstrap {
  private readonly logger = new Logger(PendingWorkRecovery.name);

  constructor(@Inject(RecoverPendingWork) private readonly recover: RecoverPendingWork) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const { triage, syncs } = await this.recover.execute();
      if (triage > 0 || syncs > 0) {
        this.logger.log(`Re-queued ${triage} pending triage job(s) and ${syncs} sync job(s)`);
      }
    } catch (error) {
      this.logger.warn(`Pending work recovery skipped: ${describeError(error)}`);
    }
  }
}
