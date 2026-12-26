/**
 * The named places of every map, as in the map data. The server names no other
 * place to the AI, and drops advice that names one. A test keeps this in step
 * with the maps.
 */
export const PLACES: Readonly<Record<string, readonly string[]>> = {
  abyss: [
    'A Site', 'B Site', 'A Link', 'A Lobby', 'A Main', 'A Secret', 'A Tower', 'A Vent', 'B Link', 'B Lobby', 'B Main', 'B Tower', 'Bridge', 'Danger',
    'Mid Bend', 'Mid Bottom', 'Mid Catwalk', 'Mid Library', 'Mid Top', 'Nest', 'Security', 'Attacker spawn', 'Defender spawn',
  ],
  ascent: [
    'A Site', 'B Site', 'A Lobby', 'A Main', 'B Lobby', 'B Main', 'Boat House', 'Catwalk', 'Cubby', 'Door', 'Garden', 'Heaven', 'Market', 'Mid',
    'Mid Bottom', 'Mid Link', 'Mid Top', 'Pizza', 'Tree', 'Window', 'Wine', 'Attacker spawn', 'Defender spawn',
  ],
  bind: [
    'A Site', 'B Site', 'A Bath', 'A Cubby', 'A Exit', 'A Link', 'A Lobby', 'A Short', 'A Teleporter', 'A Tower', 'B Exit', 'B Fountain', 'B Hall',
    'B Link', 'B Long', 'B Short', 'B Teleporter', 'Elbow', 'Garden', 'Lamps', 'Side Cave', 'Window', 'Attacker spawn', 'Defender spawn',
  ],
  corrode: [
    'A Site', 'B Site', 'A Elbow', 'A Link', 'A Lobby', 'A Main', 'Arch', 'B Elbow', 'B Link', 'B Lobby', 'B Main', 'Crane', 'Mid Bottom', 'Mid Stairs',
    'Mid Top', 'Mid Window', 'Pocket', 'Tower', 'Yard', 'Attacker spawn', 'Defender spawn',
  ],
  fracture: [
    'A Site', 'B Site', 'A Dish', 'A Door', 'A Drop', 'A Gate', 'A Hall', 'A Link', 'A Main', 'A Rope', 'B Arcade', 'B Bench', 'B Canteen', 'B Generator',
    'B Link', 'B Main', 'B Tower', 'B Tree', 'B Tunnel', 'Bridge', 'Attacker spawn', 'Defender spawn',
  ],
  haven: [
    'A Site', 'B Site', 'C Site', 'A Garden', 'A Link', 'A Lobby', 'A Long', 'A Sewer', 'A Tower', 'B Back', 'C Cubby', 'C Garage', 'C Link', 'C Lobby',
    'C Long', 'C Window', 'Mid Courtyard', 'Mid Doors', 'Mid Window', 'Attacker spawn', 'Defender spawn',
  ],
  icebox: [
    'A Site', 'B Site', 'A Belt', 'A Nest', 'A Pipes', 'A Rafters', 'A Screen', 'B Back', 'B Cubby', 'B Garage', 'B Green', 'B Hall', 'B Hut',
    'B Kitchen', 'B Orange', 'B Snow Pile', 'B Snowman', 'B Tube', 'B Yellow', 'Mid Blue', 'Mid Boiler', 'Mid Pallet', 'Attacker spawn', 'Defender spawn',
  ],
  lotus: [
    'A Site', 'B Site', 'C Site', 'A Door', 'A Link', 'A Lobby', 'A Main', 'A Stairs', 'A Top', 'A Tree', 'B Main', 'B Pillars', 'B Upper', 'C Bend',
    'C Door', 'C Gravel', 'C Link', 'C Lobby', 'C Main', 'Drop', 'Hall', 'Hut', 'Mound', 'Root', 'Rubble', 'Waterfall', 'Attacker spawn',
    'Defender spawn',
  ],
  pearl: [
    'A Site', 'B Site', 'A Art', 'A Dugout', 'A Flowers', 'A Link', 'A Main', 'A Restaurant', 'A Secret', 'B Club', 'B Hall', 'B Link', 'B Main',
    'B Ramp', 'B Screen', 'B Tower', 'B Tunnel', 'Mid Connector', 'Mid Doors', 'Mid Plaza', 'Mid Shops', 'Mid Top', 'Records', 'Water', 'Attacker spawn',
    'Defender spawn',
  ],
  split: [
    'A Site', 'B Site', 'A Back', 'A Lobby', 'A Main', 'A Rafters', 'A Ramps', 'A Screens', 'A Sewer', 'A Tower', 'B Alley', 'B Back', 'B Garage',
    'B Link', 'B Lobby', 'B Rafters', 'B Stairs', 'B Tower', 'Mid Bottom', 'Mid Mail', 'Mid Top', 'Mid Vent', 'Attacker spawn', 'Defender spawn',
  ],
  summit: [
    'A Site', 'B Site', 'A Art', 'A Cave', 'A Garden', 'A Hall', 'A Link', 'A Lobby', 'A Main', 'B Drop', 'B Gym', 'B Link', 'B Lobby', 'B Main',
    'B Tower', 'B Trophy', 'Mid Bend', 'Mid Bottom', 'Mid Fountain', 'Mid Tiles', 'Mid Top', 'Mid Window', 'Attacker spawn', 'Defender spawn',
  ],
  sunset: [
    'A Site', 'B Site', 'A Alley', 'A Link', 'A Lobby', 'A Main', 'B Lobby', 'B Main', 'B Market', 'Boba', 'Courtyard', 'Elbow', 'Mid Bottom',
    'Mid Tiles', 'Mid Top', 'Attacker spawn', 'Defender spawn',
  ],
}
