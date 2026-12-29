# What I want in the app

By Lim. Last updated: 24 December 2026.

This is my list for TIMEOUT. What we do next is in [plan.md](./plan.md).

- ✅ Built = in the code
- 🟡 Partly = some of it is built
- ⬜ Not yet = not started in the app

## Maps

| What I want | Status |
| --- | --- |
| Maps stay sharp when you zoom. No PNG maps. | ✅ Built |
| Grey floor, white lines and yellow plant areas. | ✅ Built |
| Tactics on every map in ranked now. | 🟡 Partly. Works on Abyss, Ascent, Bind, Corrode, Haven, Lotus and Sunset. Summit has no tactics yet, because there are too few pro matches on it. |

## Agents and tactics

| What I want | Status |
| --- | --- |
| Pick an agent and see where pros place or throw each skill. | ✅ Built |
| Pick a team of 5 and see only their tactics. | ✅ Built |
| Combos that need a teammate stand out in color. An open combo shows both players, their skills, where these go (our estimate) and the order. | ✅ Built |
| Show the skill icon and the time on each spot. | ✅ Built |
| Show when each agent should act: round start, rush, first blood. | ✅ Built |
| Turn the most used tactics on or off, so the map is not too busy. | ✅ Built |
| Show the best agents and pick rate for each map. | 🟡 Partly. The Teams screen shows each team's usual agents. The pick rates are counted, but they are not in the app yet. |

## Skills work like in the game

| What I want | Status |
| --- | --- |
| A skill can only go where it can reach. | ✅ Built. Some distances are estimates. |
| KAY/O flash bounces off walls. Drag it up to about 25 m. | ✅ Built |
| KAY/O can throw the flash into the sky, but not under a roof. | ✅ Built. Spots with a ? are not sure, so test them in the game. |
| Breach flash goes through the wall to the other side. | ✅ Built |
| Neon's walls run over boxes to the back of the site. Only a real wall, black on the map, stops them. | ✅ Built. In the game you must aim over the box. |
| Phoenix flash bounces off walls. | ✅ Built. Straight on after the bounce is our estimate. |
| Cypher's camera can go on the floor too, not only on a wall. | ✅ Built. The VALORANT wiki says walls only, so the app asks to test a floor spot in the game. |
| Recommended skills with only an aim look like placed ones: agent, line, skill icon in its circle. | ✅ Built. Marked "Exact spot not known", and you can drag the icon. |
| The other agents' skills follow the game too. | ✅ Built for skills you place or throw. Skills that only move or heal an agent are left out. |

## Round timeline

| What I want | Status |
| --- | --- |
| One color each for preparing, round start, mid round, time end, bomb planted and overtime. | ✅ Built. Clutch time moved to Sandbox, because where the last player stands changes too much. |

## Drawing on the map

| What I want | Status |
| --- | --- |
| A small toolbar that opens when you click it. | ✅ Built |
| Arrows for walk and go, solid lines and dashed lines. | ✅ Built |
| Kill icon and X mark. | ✅ Built |
| Enemy agents in red with an enemy tag. They can use skills too. | ✅ Built |

## Scouting one team (VALORANT category)

| What the category asks for | Status |
| --- | --- |
| Heatmap of where one team uses its skills, traps first. | ✅ Built, in the Scout screen. 53 teams, 7 maps. |
| See where a skill goes when you pick it, not only where the player stood. | ✅ Built as our estimate, for Omen's smokes, thrown skills, flashes and straight skills. Recon arrows, drones and other skills with no known end show only where the player stands. Skills placed on the map screen, such as Clove's smokes, are not in the data. |
| Each skill line shows the team, the player and the agent at one end, and the skill icon at the other. No "?". | ✅ Built. A line needs 3 or more rounds. Lines that would cross or cover another are left off the map until you point at them in the list. |
| Only what happens in the picked part of the round. | ✅ Built. When a skill is not used there, a button goes to the part where it is. |
| Every roster the team used on the map is in the list. | ✅ Built, most used first. A roster used once has too little data, so it shows what those five agents do on all the team's maps there. |
| "What stands out" follows the picked skill. | ✅ Built |
| Who holds the Operator or Odin, how often, where and when. | ✅ Built. Guns picked up during a round are not in the data. |
| Filter by team, map, player, agent, line-up, patch, side, weapon and skill. | ✅ Built. Patch and line-up are one list, so pick one of them at a time. |
| Show the numbers behind each habit. | ✅ Built |
| Ideas for Cloud9 to beat it. | ✅ Built. Test the skill spots in a custom game. |
| Check Cloud9's own habits. | ✅ Built, for Cloud9 and Cloud9 GC. |
| Made with a JetBrains tool. | 🟡 The team has to show this. Add the pictures to `AI_SHOWCASE.md`. |

## Learning from lost matches

| What I want | Status |
| --- | --- |
| Sandbox is a playground: any map, agents, skills and drawings. | ✅ Built. Each map keeps its own board. |
| Set up a clutch in Sandbox, 1v1 to 1v5. | ✅ Built. You put the players down yourself. |
| A list of the matches Cloud9 lost. | ✅ Built, as a layer in Sandbox. It is off at the start, and has a Close button. 22 maps for Cloud9 and 11 for Cloud9 GC. |
| See why we lost and how to overcome it. | ✅ Built. The steps are general advice, so check them with a coach. |
| See how each player died: when, who shot them, with what, and which enemy skills. | ✅ Built, one line for every death, and the map shows it. |
| Every round: spike plant, how long it took, skills used by us and by the enemy. | ✅ Built. The data leaves out a few ultimates, so there is no ultimate count. |
| A coach that learns from pro matches and says how to overcome it. | ✅ Built, from 1,983 pro maps. |
| The same with AI. | ✅ Built with Gemini, and on in the live app. It names real places from the match and from pro teams. |
| An AI chat to test an idea, such as "KAY/O to A, 4 players on B", with the pro win rate. | ✅ Built with Gemini, in the tab **Ask AI**. It shows how often pros won with it and from how many rounds, or says there is too little data. |
| Talk with the AI, and get a summary of the chat only when I ask for it. | ✅ Built. The button **Sum up this chat** makes it. |
| Draw a tactic, explain it, and let the AI see it. | ✅ Built. The AI gets the agents, skills and arrows by the names of the places. |
| An AI coach for one round, that shows which round it looks at, or for the whole match. | ✅ Built. Press the button to start it. |
| The AI coach's advice in 4 parts: Say this, Who does what, Plan B, Watch out. | ✅ Built, for one round and for the whole match. |
| Draw on the map of a lost match. | ✅ Built, with the same tools as Agent tactics. |

## Pro teams

| What I want | Status |
| --- | --- |
| A list of pro teams with their players, win rate and how they play. | ✅ Built, with 54 teams. Some players may have changed teams since. |
| Each team shows its real logo. | 🟡 Partly. 38 teams have it, all 21 VCT teams included. No source we may use has the small Game Changers teams, so they keep a drawn badge. Logos are off at the start, because the hackathon rules ask for permission. One switch turns them on. |
| Teams with under 10 maps are hidden at the start. | ✅ Built, with a box to show them. |

## Look and words

| What I want | Status |
| --- | --- |
| Real agent pictures. | ✅ Built |
| More icons, also for attack and defense, in a clean style like tracker.gg. | ✅ Built |
| Simple, short words everywhere. | ✅ Built |
| A step-by-step guide for new users, with smooth movement and a "?" button to play it again. It also teaches the AI coach and the AI chat. | ✅ Built |

## AI, videos and cloud

| What I want | Status |
| --- | --- |
| AI watches pro match videos and finds tactics. | ⬜ Not yet. The tactics now come from pro match data, not video. |
| Short videos that teach how to use each skill. | 🟡 Partly. Each skill can show videos now. We still have to record them. |
| Run the app on Google Cloud. | ✅ Built. It is online at https://timeout-ywjweuwysq-as.a.run.app |
| Store videos, team data and tactics on Google Cloud. | 🟡 Partly. Videos and shared plans get their own storage. Pro team data and pro tactics are inside the app, which runs on Google Cloud. |
| Share a plan with a link. | ✅ Built |
