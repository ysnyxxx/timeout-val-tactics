import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'

import { GameIcon } from './GameIcons.tsx'
import { TeamBadge } from './TeamBadge.tsx'

export interface TeamOption {
  readonly value: string
  readonly name: string
}

interface TeamSelectProps {
  readonly label: string
  readonly value: string | null
  readonly onChange: (value: string | null) => void
  readonly groups: readonly { readonly name: string; readonly teams: readonly TeamOption[] }[]
  /** Text for no team in particular. Without it, one team is always picked. */
  readonly anyLabel?: string
}

/** Longer lists get a search box. */
const SEARCH_FROM = 9
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A drop-down list of teams with their badges, which a normal select can't show. */
export function TeamSelect({ label, value, onChange, groups, anyLabel }: TeamSelectProps) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const picked = groups.flatMap((g) => g.teams).find((t) => t.value === value)
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  return (
    <div
      className="team-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button} type="button" className="team-select__button" aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${label}: ${picked?.name ?? anyLabel ?? 'none'}`}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
          event.preventDefault()
          setOpen(true)
        }}
      >
        <OptionFace name={picked?.name ?? null} anyLabel={anyLabel} />
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <TeamOptions
          label={label} value={picked?.value ?? null} groups={groups} anyLabel={anyLabel} onClose={close}
          onPick={(next) => {
            onChange(next)
            close()
          }}
        />
      )}
    </div>
  )
}

function OptionFace({ name, anyLabel }: { readonly name: string | null; readonly anyLabel: string | undefined }) {
  return (
    <>
      {name === null ? <span className="team-select__any"><GameIcon name="all" size={14} /></span> : <TeamBadge name={name} />}
      <span className="team-select__name">{name ?? anyLabel}</span>
    </>
  )
}

function TeamOptions({ label, value, groups, anyLabel, onPick, onClose }: Pick<TeamSelectProps, 'label' | 'value' | 'groups' | 'anyLabel'> & {
  readonly onPick: (value: string | null) => void
  readonly onClose: () => void
}) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const searchable = groups.reduce((sum, g) => sum + g.teams.length, 0) >= SEARCH_FROM

  const wanted = plain(query.trim())
  const shown = groups.map((g) => ({ ...g, teams: g.teams.filter((t) => plain(t.name).includes(wanted)) })).filter((g) => g.teams.length > 0)
  const values: readonly (string | null)[] = [
    ...(anyLabel !== undefined && wanted === '' ? [null] : []),
    ...shown.flatMap((g) => g.teams.map((t) => t.value)),
  ]
  const [active, setActive] = useState(() => Math.max(0, values.indexOf(value)))
  const activeId = values.length === 0 ? undefined : `${id}-${active}`

  useEffect(() => {
    (search.current ?? list.current)?.focus()
  }, [])
  useEffect(() => {
    if (activeId !== undefined) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const onKeyDown = (event: KeyboardEvent) => {
    const last = values.length - 1
    const to = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1) }[event.key]
    if (event.key === 'Escape') onClose()
    else if (event.key === 'Enter' && values.length > 0) onPick(values[active]!)
    else if (to !== undefined && values.length > 0) setActive(to)
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  const option = (of: string | null, name: string | null) => {
    const index = values.indexOf(of)
    return (
      <div
        key={of ?? ''} id={`${id}-${index}`} role="option" aria-selected={of === value} data-active={index === active || undefined}
        onPointerMove={() => setActive(index)} onClick={() => onPick(of)}
      >
        <OptionFace name={name} anyLabel={anyLabel} />
      </div>
    )
  }
  return (
    <div className="team-select__pop" onKeyDown={onKeyDown}>
      {searchable && (
        <input
          ref={search} type="search" placeholder="Find a team" value={query} autoComplete="off"
          role="combobox" aria-label={`Find: ${label}`} aria-expanded aria-controls={id} aria-activedescendant={activeId}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
        />
      )}
      {/* Keeps the focus where the keys work while an option is clicked. */}
      <div
        ref={list} id={id} role="listbox" aria-label={label} tabIndex={-1} aria-activedescendant={searchable ? undefined : activeId}
        onMouseDown={(event) => event.preventDefault()}
      >
        {values[0] === null && option(null, null)}
        {shown.map((g) => (
          <div key={g.name} role="group" aria-label={g.name}>
            <p aria-hidden>{g.name}</p>
            {g.teams.map((t) => option(t.value, t.name))}
          </div>
        ))}
        {values.length === 0 && <p>No team found.</p>}
      </div>
    </div>
  )
}
