# What TraceHandoff adds

## Established techniques

Exact quotations, human approval, optimistic version checks, transactional claims, and idempotent retries are established techniques. A quotation shows what was said. A human decision authorizes an action. Each technique addresses a different failure mode.

## The combination

TraceHandoff makes these techniques part of one execution path. It grounds a proposed task, owner, and deadline in exact spans. Two Gemini models then search the full supplied notes for counter-evidence. Their role is veto-only. The server verifies any quoted objection against the source, and an unavailable challenge also holds execution. The approver sees the later notes and acknowledges them before issuing a named approval. The server binds that approval to the current commitment version, checks it again at execution, and claims the write transactionally. Repeating a completed execution returns the stored receipt for the original write.

## What appears distinctive

The same commitment carries source evidence, counter-evidence review, and the operator’s authorization through to a version-bound write and a replayable receipt. That is the product’s differentiation. The [competitive comparison](COMPETITIVE_ANALYSIS.md) compares publicly documented capabilities. The [recorded sandbox write](../docs/ui/real-write.mp4) shows the implemented path.

## Related approaches

Microsoft’s Agent Governance Toolkit can evaluate a proposed tool call against a runtime policy before it executes. CaMeL addresses indirect prompt injection by separating trusted control flow from untrusted data and using capabilities to restrict data flows. VIGIL targets injection through tool metadata and feedback during agent execution, verifying proposed steps against user intent before committing them. TraceHandoff focuses on the commitment lifecycle in natural-language-to-action handoffs, surfacing quoted counter-evidence from meeting notes and invalidating approval when the commitment version changes. [Microsoft Agent Governance Toolkit quickstart](https://github.com/microsoft/agent-governance-toolkit/blob/main/docs/quickstart.md#evaluate-a-tool-call) · [CaMeL paper](https://arxiv.org/abs/2503.18813) · [VIGIL paper](https://aclanthology.org/2026.acl-long.443/) · [TraceHandoff verification](../VERIFICATION.md)

## Why use it instead of adding human approval to an agent?

A person approving an agent’s summary may never see a cancellation later in the meeting. TraceHandoff shows the exact commitment, requires acknowledgement of the later notes, and runs two full-note searches for verifiable counter-evidence. A quoted objection or unavailable challenge holds the action. The server checks the approved commitment version again before it claims a write, so superseded approvals cannot execute. Across two independent synthetic batches, 0/65 unsafe actions were executable and 0/11 lifecycle changes left an old approval executable. These results describe the tested scenarios. [Published verification](../VERIFICATION.md)
