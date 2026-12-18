import { describe, expect, it } from 'vitest'
import { splitListings } from '../pages/Shortlist'

describe('splitListings', () => {
  it('splits on blank lines and dash rules, drops fragments and caps at eight', () => {
    expect(splitListings('RTX 3080 10GB like new $420\n\nRX 6800 XT used $380\n---\nshort')).toHaveLength(2)
    expect(splitListings(Array.from({ length: 12 }, (_, i) => `RTX 3070 listing number ${i}`).join('\n\n'))).toHaveLength(8)
  })
})
