/** What the next click or drag on the map does. */
export type Tool = 'move' | 'go' | 'walk' | 'solid' | 'dashed' | 'kill' | 'cross' | { readonly enemy: string } | { readonly ally: string }

/** How each drawing tool's line looks. */
const LINE_TOOLS = {
  go: { arrow: true, dashed: false },
  walk: { arrow: true, dashed: true },
  solid: { arrow: false, dashed: false },
  dashed: { arrow: false, dashed: true },
} as const

export const lineTool = (tool: Tool) =>
  typeof tool === 'string' && tool in LINE_TOOLS ? LINE_TOOLS[tool as keyof typeof LINE_TOOLS] : null
