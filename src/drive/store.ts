import { useSyncExternalStore } from 'react'

const ears = new Set<() => void>()
let present = false

export const drive = {
  get present() { return present },
  set present(next) { if (next === present) return; present = next; ears.forEach((tell) => tell()) },
}
const listen = (tell: () => void) => { ears.add(tell); return () => { ears.delete(tell) } }
export const useDrivePresent = () => useSyncExternalStore(listen, () => present)
