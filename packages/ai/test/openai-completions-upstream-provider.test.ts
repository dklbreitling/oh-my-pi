import { describe, expect, it } from "bun:test";
import { chunk, gpt4oMini, runStream, userContext } from "./helpers/tai8";

// Aggregators (OpenRouter, …) report the serving upstream via a top-level `provider`
// field on every chunk; it is surfaced on the assistant message for attribution.
describe("openai-completions upstream provider capture", () => {
	it.each([["Anthropic"], [undefined]])("records upstream provider %p", async provider => {
		const { result } = await runStream(gpt4oMini, userContext(), [
			[
				chunk({ provider, choices: [{ index: 0, delta: { content: "Hi" } }] }),
				chunk({ provider, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
			],
		]);

		expect(result.upstreamProvider).toBe(provider);
		expect(result.content).toEqual([{ type: "text", text: "Hi" }]);
	});

	// A router alias (`cloudflare/auto`) names the model it selected in each chunk's `model`
	// field. That id becomes `upstreamModel`, so usage is priced and attributed to the model
	// that served the turn. Chunks naming the requested id leave it unset, and so does a plain
	// provider's dated snapshot: that is the requested model, not another one.
	it.each([
		["cloudflare/auto", "claude-haiku-5-5", "claude-haiku-5-5"],
		["cloudflare/auto", "cloudflare/auto", undefined],
		["gpt-4o-mini", "gpt-4o-mini-2024-07-18", undefined],
	])("requesting %p, chunks naming %p record upstreamModel %p", async (requested, reported, expected) => {
		const requestedModel = { ...gpt4oMini, id: requested } satisfies typeof gpt4oMini;
		const { result } = await runStream(requestedModel, userContext(), [
			[
				chunk({ model: reported, choices: [{ index: 0, delta: { content: "Hi" } }] }),
				chunk({ model: reported, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
			],
		]);

		expect(result.model).toBe(requested);
		expect(result.upstreamModel).toBe(expected);
	});
});
