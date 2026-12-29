export type Role = 'duelist' | 'initiator' | 'controller' | 'sentinel'

export const ROLES: readonly (readonly [Role, string])[] = [
  ['duelist', 'Duelist'], ['initiator', 'Initiator'], ['controller', 'Controller'], ['sentinel', 'Sentinel'],
]

/** The role the game gives each agent. */
export const AGENT_ROLES: Readonly<Record<string, Role>> = {
  hush: 'duelist', iso: 'duelist', jett: 'duelist', neon: 'duelist', phoenix: 'duelist',
  raze: 'duelist', reyna: 'duelist', waylay: 'duelist', yoru: 'duelist',
  breach: 'initiator', fade: 'initiator', gekko: 'initiator', 'kay/o': 'initiator',
  skye: 'initiator', sova: 'initiator', tejo: 'initiator',
  astra: 'controller', brimstone: 'controller', clove: 'controller', harbor: 'controller',
  miks: 'controller', omen: 'controller', viper: 'controller',
  chamber: 'sentinel', cypher: 'sentinel', deadlock: 'sentinel', killjoy: 'sentinel',
  sage: 'sentinel', veto: 'sentinel', vyse: 'sentinel',
}
