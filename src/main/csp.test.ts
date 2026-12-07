import { describe, it, expect } from 'vitest'
import { relaxImgDataCsp, withDataSource } from './csp'

describe('withDataSource', () => {
  it('appends data: to a source list', () => {
    expect(withDataSource("'self' https:")).toBe("'self' https: data:")
  })

  it("replaces 'none', which must stand alone", () => {
    expect(withDataSource("'none'")).toBe('data:')
  })

  it('leaves a list that already allows data: untouched', () => {
    expect(withDataSource("'self' data:")).toBe("'self' data:")
  })
})

describe('relaxImgDataCsp', () => {
  it('relaxes only img-src and leaves every other directive alone', () => {
    expect(relaxImgDataCsp("default-src 'self'; img-src 'self'; script-src 'unsafe-inline'")).toBe(
      "default-src 'self'; img-src 'self' data:; script-src 'unsafe-inline'"
    )
  })

  it("turns img-src 'none' into data: rather than appending to it", () => {
    expect(relaxImgDataCsp("img-src 'none'")).toBe('img-src data:')
  })

  it('adds an explicit img-src when only default-src governs images', () => {
    expect(relaxImgDataCsp("default-src 'self' https:")).toBe(
      "default-src 'self' https:; img-src 'self' https: data:"
    )
  })

  it('is idempotent on a policy that already allows data: images', () => {
    const csp = "default-src 'self'; img-src 'self' data:"
    expect(relaxImgDataCsp(csp)).toBe(csp)
  })

  it('adds nothing when neither img-src nor default-src is present', () => {
    expect(relaxImgDataCsp("script-src 'self'")).toBe("script-src 'self'")
  })
})
