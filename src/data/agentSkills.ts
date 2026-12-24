/**
 * Every agent's skills that show on a map, so all agents can be used on every
 * map, also when no pro played them there. Skills that only move or heal the
 * agent are left out, and so are the ones that need an enemy or a teammate to
 * aim at.
 */
export const AGENT_SKILLS: Readonly<Record<string, readonly string[]>> = {
  astra: ['nebula-dissipate', 'gravity-well', 'nova-pulse', 'cosmic-divide'],
  breach: ['fault-line', 'flashpoint', 'aftershock', 'rolling-thunder'],
  brimstone: ['sky-smoke', 'incendiary', 'stim-beacon', 'orbital-strike'],
  chamber: ['trademark'],
  clove: ['ruse', 'meddle'],
  cypher: ['trapwire', 'cyber-cage', 'spycam', 'neural-theft'],
  deadlock: ['gravnet', 'sonic-sensor', 'barrier-mesh', 'annihilation'],
  fade: ['haunt', 'prowler', 'seize', 'nightfall'],
  gekko: ['dizzy', 'wingman', 'mosh-pit', 'thrash'],
  harbor: ['cove', 'high-tide', 'storm-surge', 'reckoning'],
  hush: ['flashbulb', 'displacement', 'suspension'],
  iso: ['undercut', 'contingency', 'kill-contract'],
  jett: ['cloudburst'],
  'kay/o': ['flash-drive', 'zero-point', 'frag-ment', 'null-cmd'],
  killjoy: ['turret', 'alarmbot', 'nanoswarm', 'lockdown'],
  miks: ['waveform', 'm-pulse', 'bassquake'],
  neon: ['relay-bolt', 'fast-lane'],
  omen: ['dark-cover', 'paranoia'],
  phoenix: ['curveball', 'hot-hands', 'blaze'],
  raze: ['paint-shells', 'boom-bot', 'blast-pack', 'showstopper'],
  reyna: ['leer'],
  sage: ['slow-orb', 'barrier-orb'],
  skye: ['guiding-light', 'trailblazer', 'regrowth'],
  sova: ['recon-bolt', 'owl-drone', 'shock-bolt', "hunter's-fury"],
  tejo: ['guided-salvo', 'stealth-drone', 'special-delivery', 'armageddon'],
  veto: ['chokehold', 'interceptor', 'crosscut'],
  viper: ['toxic-screen', 'poison-cloud', 'snake-bite', "viper's-pit"],
  vyse: ['shear', 'razorvine', 'arc-rose', 'steel-garden'],
  waylay: ['saturate', 'convergent-paths'],
  yoru: ['blindside', 'fakeout'],
}
