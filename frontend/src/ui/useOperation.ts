import { useLayoutEffect, useMemo } from 'react'
import { operations } from '../ports/operation.ts'

// Bind a pending read to committed selection and permission state, not a
// callback closure. Cleanup also invalidates operations on unmount.
export function useOperation(...context: unknown[]) {
  const gate = useMemo(operations, [])
  useLayoutEffect(() => gate.invalidate, context)
  return gate.begin
}
