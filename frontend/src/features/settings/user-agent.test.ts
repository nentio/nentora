import { expect, it } from 'vitest'
import { describeUserAgent } from './user-agent'

it('recognizes common browsers and systems', () => {
  const chrome =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  expect(describeUserAgent(chrome)).toBe('Chrome on macOS')
  expect(describeUserAgent(`${chrome} Edg/140.0.0.0`)).toBe('Edge on macOS')
  expect(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1',
    ),
  ).toBe('Safari on iOS')
  expect(describeUserAgent('')).toBe('Unknown device')
})
