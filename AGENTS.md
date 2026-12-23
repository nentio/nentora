# Engineering Guidelines

## Changes

- Keep changes small, focused, and easy to review.
- Keep commits atomic and independently buildable.
- Do not mix refactoring with feature changes.
- Avoid unrelated changes, including formatting.
- Do not expand the scope of a task without explicit approval.

## Code Quality

- Prefer the smallest correct solution.
- Prioritize simplicity, readability, and maintainability.
- Avoid unnecessary dependencies and premature abstractions.
- Do not implement speculative features or hypothetical requirements.
- Follow existing conventions unless there is a good reason to deviate.
- Fix root causes instead of masking symptoms.

## Comments

- Do not add code comments unless explicitly requested.
- Write self-explanatory code through meaningful naming and clear structure.
- Preserve existing comments unless they become inaccurate due to your changes.

## Testing

- Verify changes before declaring a task complete.
- Add regression tests for bug fixes.
- Never weaken, disable, or remove tests just to make them pass.
- Report any checks that could not be performed.

## Collaboration

- Ask before making significant architectural changes.
- Explain trade-offs when proposing technical decisions.
- Do not commit or push unless explicitly requested.
- Never discard or overwrite unrelated user changes.
- Clearly communicate uncertainties and limitations.

## Cleanup

- Remove all traces of deleted features or obsolete code.
- Remove unused imports, dependencies, types, functions, files, and assets.
- Remove obsolete configuration, environment variables, tests, and documentation.
- Do not leave commented-out code, dead code, unused exports, or placeholder implementations.
- Do not introduce backward compatibility layers unless explicitly requested.
- Verify that no dangling references remain after removal.
- Keep cleanup within the scope of the requested changes.

## AI Disclosure

If AI was used for a commit, add a generic `AI-assisted` trailer to the commit message.
Do NOT add any info mentioning the particular model or the AI service.
Do NOT list an AI service as the author name/email.
