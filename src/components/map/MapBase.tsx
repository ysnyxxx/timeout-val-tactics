import type { MapAreas } from '../../data/mapAreas.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import { MAP_GEOMETRY, MAP_SIZE } from '../../data/sampleData.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { isSpawn, layoutTags, pinBox, siteLetter, type LabelPlace, type PlaceTag, type Rect } from './labelLayout.ts'

/**
 * The plain map every screen draws first: dark background, grey floor and
 * yellow plant areas. The walls go on top with `BlueprintWalls`.
 */
export function MapBase({ idPrefix, geometry = MAP_GEOMETRY }: {
  /** SVG ids are shared by the whole page, so each map needs its own. */
  readonly idPrefix: string
  readonly geometry?: MapGeometry
}) {
  const place = `translate(${geometry.offset.x} ${geometry.offset.y}) scale(${geometry.scale})`
  return (
    <g>
      <defs>
        <clipPath id={`${idPrefix}-floor`}>
          <path d={geometry.floor} transform={place} clipRule="evenodd" />
        </clipPath>
      </defs>
      <rect
        x={-4 * MAP_SIZE} y={-4 * MAP_SIZE} width={9 * MAP_SIZE} height={9 * MAP_SIZE} fill="var(--bp-bg)"
      />
      <g transform={place}>
        <path d={geometry.floor} fill="var(--bp-floor)" fillRule="evenodd" />
        {geometry.sites.map((d) => (
          <path key={d} d={d} fill="var(--bp-plant)" fillOpacity="0.5" fillRule="evenodd" />
        ))}
      </g>
    </g>
  )
}

/** Faint dashed lines where one place ends and the next begins. */
export function AreaBorders({ geometry: { offset, scale }, areas }: {
  readonly geometry: MapGeometry
  readonly areas: MapAreas
}) {
  return (
    <path
      className="map-borders" d={areas.borders} transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}
      fill="none" stroke="var(--bp-label)" strokeOpacity="0.75" strokeWidth="0.7" strokeDasharray="2.4 2"
      style={{ pointerEvents: 'none' }}
    />
  )
}

/** Red pins with the site letter. */
function SitePins({ places }: { readonly places: readonly LabelPlace[] }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {places.map(({ id, name, position: { x, y } }) => {
        const letter = siteLetter(name)
        return letter === null ? null : (
          <g key={id} transform={`translate(${x} ${y})`}>
            <rect x="-3.5" y="-3.5" width="7" height="7" fill="var(--bp-marker)" />
            <path d="M0 -7L-10.5 -17.5A16.5 16.5 0 1 1 10.5 -17.5Z" fill="var(--bp-marker)" />
            <text y="-23.5" textAnchor="middle" fontSize="18" fontWeight="800" fill="#ffffff">{letter}</text>
          </g>
        )
      })}
    </g>
  )
}

/** Site pins, spawn names, and a tag for every other place. */
export function MapLabels({ places, fontSize = 11, activeId = null, onPoint }: {
  readonly places: readonly LabelPlace[]
  readonly fontSize?: number
  /** Place being pointed at. */
  readonly activeId?: string | null
  /** Called when the pointer or the keyboard reaches a place, and with null when it leaves. */
  readonly onPoint?: (place: { id: string; dot: Element } | null) => void
}) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {layoutTags(places, fontSize).map((tag) => (
        <g key={tag.id}>
          <rect
            x={tag.at.x - 7} y={tag.at.y - 7} width="14" height="14" fill="none"
            stroke="var(--bp-label)" strokeOpacity="0.6" strokeWidth="0.8"
          />
          <path d={`M${tag.at.x} ${tag.at.y - 4}l4 4l-4 4l-4 -4Z`} fill="var(--bp-marker)" />
          <path d={tagShape(tag)} fill="var(--bp-label)" />
          <text
            x={tag.box.x + tag.box.w / 2} y={tag.box.y + tag.box.h / 2 + fontSize * 0.36} textAnchor="middle"
            fontSize={fontSize} fontWeight="750" letterSpacing="0.03em" fill="var(--bp-label-text)"
          >
            {tag.text}
          </text>
        </g>
      ))}
      {places.filter((p) => isSpawn(p.name)).map((p) => (
        <text
          key={p.id} x={p.position.x} y={p.position.y + fontSize * 0.55} textAnchor="middle"
          fontSize={fontSize * 1.55} fontWeight="850" fill="var(--bp-label)" stroke="var(--bp-bg)"
          strokeWidth={fontSize * 0.35} paintOrder="stroke"
        >
          {p.name.toUpperCase()}
        </text>
      ))}
      <SitePins places={places} />
      {onPoint !== undefined && [
        // Pins first: a dot half under a pin can still be pointed at.
        ...places.filter((p) => siteLetter(p.name) !== null).map((p) => ({ id: p.id, text: p.name, at: p.position, boxes: [pinBox(p.position)] })),
        ...layoutTags(places, fontSize).map(({ id, text, at, box }) => ({ id, text, at, boxes: [dotBox(at), box] })),
      ].map(({ id, text, at, boxes }) => (
        <g
          key={id} className="map-place" role="img" tabIndex={0} aria-label={text}
          onPointerEnter={(event) => onPoint({ id, dot: event.currentTarget.lastElementChild! })}
          onPointerLeave={() => onPoint(null)}
          onFocus={(event) => onPoint({ id, dot: event.currentTarget.lastElementChild! })}
          onBlur={() => onPoint(null)}
        >
          {boxes.map(({ x, y, w, h }) => <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} fill="transparent" />)}
          <circle
            cx={at.x} cy={at.y} r="11" fill="none" strokeWidth="2.5"
            stroke={id === activeId ? 'var(--bp-marker)' : 'none'}
          />
        </g>
      ))}
    </g>
  )
}

/** Big enough to point at easily. */
const dotBox = ({ x, y }: Vec2): Rect => ({ x: x - 16, y: y - 16, w: 32, h: 32 })

/** A box with a point towards its marker. */
function tagShape({ side, at, box: { x, y, w, h } }: PlaceTag): string {
  const point = {
    right: `M${x} ${y}L${x - 6} ${at.y}L${x} ${y + h}Z`,
    left: `M${x + w} ${y}L${x + w + 6} ${at.y}L${x + w} ${y + h}Z`,
    above: `M${at.x - 7} ${y + h}L${at.x} ${y + h + 6}L${at.x + 7} ${y + h}Z`,
    below: `M${at.x - 7} ${y}L${at.x} ${y - 6}L${at.x + 7} ${y}Z`,
  }
  return `M${x} ${y}h${w}v${h}h${-w}Z${point[side]}`
}
