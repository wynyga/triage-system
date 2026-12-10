import { describeError } from '../../domain/errors.js';
import type {
  TriageClassification,
  TriageClassifier,
} from '../../domain/ports/triage-classifier.port.js';
import type { LlmProvider } from './llm-provider.js';
import { buildTriagePrompt } from './triage-prompt.js';
import { parseTriageOutput } from './triage-output.parser.js';

/** `TriageClassifier` adapter: prompt -> LLM provider -> safe parser. Never throws. */
export class LlmTriageClassifier implements TriageClassifier {
  constructor(private readonly provider: LlmProvider) {}

  async classify(messageText: string): Promise<TriageClassification> {
    const model = this.provider.model;
    let rawOutput: string;
    try {
      rawOutput = await this.provider.complete(buildTriagePrompt(messageText));
    } catch (error) {
      return {
        ok: false,
        reason: `LLM call failed: ${describeError(error)}`,
        model,
        rawOutput: null,
      };
    }

    const parsed = parseTriageOutput(rawOutput);
    return parsed.ok
      ? { ok: true, output: parsed.value, model, rawOutput }
      : { ok: false, reason: parsed.reason, model, rawOutput };
  }
}
