/** Minimal types for the parts of d3-force-3d this site uses (the package ships none). */
declare module 'd3-force-3d' {
  export interface SimNode {
    id?: string
    index?: number
    x?: number
    y?: number
    z?: number
    vx?: number
    vy?: number
    vz?: number
    fx?: number | null
    fy?: number | null
    fz?: number | null
  }
  export interface SimLink<N extends SimNode = SimNode> {
    source: string | N
    target: string | N
  }
  type Accessor<T, R> = R | ((d: T, i: number) => R)

  export interface Force<N extends SimNode = SimNode> {
    (alpha: number): void
    initialize?: (nodes: N[], ...args: unknown[]) => void
  }
  export interface Simulation<N extends SimNode = SimNode> {
    nodes(): N[]
    nodes(nodes: N[]): this
    force(name: string): Force<N> | undefined
    force(name: string, force: Force<N> | null): this
    numDimensions(n: 1 | 2 | 3): this
    alpha(): number
    alpha(a: number): this
    alphaMin(a: number): this
    alphaDecay(a: number): this
    velocityDecay(a: number): this
    randomSource(fn: () => number): this
    tick(iterations?: number): this
    stop(): this
  }
  export interface LinkForce<N extends SimNode, L extends SimLink<N>> extends Force<N> {
    id(fn: (d: N) => string): this
    links(links: L[]): this
    distance(d: Accessor<L, number>): this
    strength(s: Accessor<L, number>): this
  }
  export interface ManyBodyForce<N extends SimNode> extends Force<N> {
    strength(s: Accessor<N, number>): this
    distanceMax(d: number): this
    theta(t: number): this
  }
  export interface PositionForce<N extends SimNode> extends Force<N> {
    strength(s: Accessor<N, number>): this
  }
  export function forceSimulation<N extends SimNode>(nodes?: N[], numDimensions?: 1 | 2 | 3): Simulation<N>
  export function forceLink<N extends SimNode, L extends SimLink<N>>(links?: L[]): LinkForce<N, L>
  export function forceManyBody<N extends SimNode>(): ManyBodyForce<N>
  export function forceCenter<N extends SimNode>(x?: number, y?: number, z?: number): Force<N>
  export function forceX<N extends SimNode>(x?: Accessor<N, number>): PositionForce<N>
  export function forceY<N extends SimNode>(y?: Accessor<N, number>): PositionForce<N>
  export function forceZ<N extends SimNode>(z?: Accessor<N, number>): PositionForce<N>
}
