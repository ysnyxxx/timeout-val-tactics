import type { CSSProperties } from 'react'

import type { MapTactics } from '../../data/tactics.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import { BlueprintCallouts, BlueprintWalls, SiteTints } from '../map/BlueprintLayers.tsx'

interface Theme {
  /** Outside the playable area. */
  readonly ground: string
  readonly floor: string
  readonly edge: string
  readonly wall: string
}

/** Each map's own colours, after its setting. */
const THEMES: Readonly<Record<string, Theme>> = {
  haven: { ground: '#18241d', floor: '#8a7a4e', edge: '#3d3420', wall: '#f1e3b8' },
  lotus: { ground: '#10252a', floor: '#4f8a78', edge: '#1c3f3b', wall: '#d5f2dc' },
  bind: { ground: '#2a1d14', floor: '#b08850', edge: '#573d1f', wall: '#ffe9bf' },
  sunset: { ground: '#2a1626', floor: '#b5714f', edge: '#5a2b2c', wall: '#ffe0c4' },
  corrode: { ground: '#1c2420', floor: '#7f8a63', edge: '#39402b', wall: '#e9efcf' },
  abyss: { ground: '#0f1530', floor: '#5b6ba3', edge: '#232c57', wall: '#d9e2ff' },
  ascent: { ground: '#14243a', floor: '#a3815f', edge: '#4c3628', wall: '#ffead2' },
}

/** Vector map in colour. */
export function ColorMap({ map }: { readonly map: MapTactics }) {
  const { geometry } = map
  const theme = THEMES[map.id]!
  const place = `translate(${geometry.offset.x} ${geometry.offset.y}) scale(${geometry.scale})`
  const colors = {
    '--bp-wall-top': theme.wall,
    '--bp-label': '#ffffff',
    '--bp-plant': '#ffffff',
    '--bp-elevated': '#ffffff',
    '--bp-bg': '#10141d',
  } as CSSProperties

  return (
    <g style={colors}>
      <rect
        x={-4 * MAP_SIZE} y={-4 * MAP_SIZE} width={9 * MAP_SIZE} height={9 * MAP_SIZE} fill={theme.ground}
      />
      {/* A darker copy underneath gives the floor some height. */}
      <path d={geometry.floor} transform={`translate(0 9) ${place}`} fill={theme.edge} fillRule="evenodd" />
      <path d={geometry.floor} transform={place} fill={theme.floor} fillRule="evenodd" />
      <SiteTints idPrefix="tac" geometry={geometry} places={map.places} />
      <g transform={place}>
        {geometry.sites.map((d) => (
          <path key={d} d={d} fill="#ffffff" fillOpacity="0.2" fillRule="evenodd" />
        ))}
      </g>
      <BlueprintWalls geometry={geometry} />
      <BlueprintCallouts fontSize={13} callouts={map.places} />
    </g>
  )
}
