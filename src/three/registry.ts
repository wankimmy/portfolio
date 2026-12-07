/**
 * Which 3D views are on screen. The persistent canvas re-renders on page scroll only while at least one
 * registered view is visible (so a Drei <View> stays glued to its DOM box), and never otherwise.
 * Plain module state: no React, no three.js, safe to import from the main chunk.
 */
const visible = new Set<string>()

export function setViewVisible(key: string, on: boolean): void {
  if (on) visible.add(key)
  else visible.delete(key)
}

export const anyViewVisible = (): boolean => visible.size > 0
