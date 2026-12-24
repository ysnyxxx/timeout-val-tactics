"""Named places on each map, in drawing units: name -> (x, y, site).

Read off the callout labels in Icarus (Apache-2.0, see NOTICE), except Ascent,
which repeats MAP_CALLOUTS in src/data/sampleData.ts. Checked against the game's
own callout list (valorant-api.com, 24 December 2026). Ascent also marks its
two upper-level places, and its spawns are where players stand as the round opens.

`Areas` says which place a position belongs to. Run build_map_areas.py after
changing a place.
"""
import json
from pathlib import Path

PLACES = {
    "ascent": {"A Site": (362, 158, "a"), "Heaven": (363, 116, "a"), "Window": (304, 117, "a"),
               "A Main": (340, 229, "a"), "A Lobby": (306, 288, "a"), "Door": (338, 194, "a"),
               "Garden": (286, 137, "a"), "Wine": (404, 222, "a"), "Mid Bottom": (198, 183, "mid"),
               "Tree": (293, 185, "a"), "Mid": (200, 222, "mid"), "Mid Top": (237, 314, "mid"),
               "Catwalk": (225, 270, "mid"), "Cubby": (264, 215, "mid"), "Pizza": (212, 143, "mid"),
               "Market": (167, 141, "mid"), "Mid Link": (153, 244, "mid"), "B Site": (58, 148, "b"),
               "Boat House": (15, 127, "b"), "B Main": (105, 186, "b"), "B Lobby": (90, 260, "b"),
               "Attacker spawn": (165, 412, "mid"), "Defender spawn": (225, 46, "mid")},
    "haven": {"A Site": (375, 172, "a"), "B Site": (198, 187, "b"), "C Site": (34, 169, "c"),
              "Mid Window": (199, 318, "mid"), "Mid Courtyard": (196, 274, "mid"), "A Lobby": (260, 296, "a"),
              "A Long": (338, 274, "a"), "A Sewer": (255, 232, "a"), "A Link": (266, 180, "a"),
              "B Back": (198, 140, "b"), "A Tower": (367, 148, "a"), "C Garage": (136, 232, "c"),
              "C Window": (134, 196, "c"), "C Link": (122, 144, "c"), "Defender spawn": (240, 70, "mid"),
              "Attacker spawn": (182, 426, "mid"), "A Garden": (244, 358, "a"), "C Lobby": (92, 338, "c"),
              "C Long": (40, 322, "c"), "C Cubby": (50, 286, "c"), "Mid Doors": (136, 282, "mid")},
    "abyss": {"A Site": (404, 183, "a"), "B Site": (42, 180, "b"),
              "Mid Catwalk": (249, 254, "mid"), "A Vent": (292, 224, "a"), "Mid Library": (210, 214, "mid"),
              "Mid Bottom": (211, 308, "mid"), "Mid Bend": (178, 260, "mid"), "B Lobby": (99, 390, "b"),
              "B Main": (125, 288, "b"), "Nest": (54, 318, "b"), "Danger": (20, 264, "b"),
              "B Tower": (90, 136, "b"), "B Link": (149, 154, "b"), "Mid Top": (250, 140, "mid"),
              "Defender spawn": (248, 48, "mid"), "Attacker spawn": (256, 428, "mid"), "A Secret": (378, 88, "a"),
              "Bridge": (438, 222, "a"), "A Main": (410, 294, "a"), "A Lobby": (344, 366, "a"),
              "A Link": (333, 144, "a"), "A Tower": (340, 232, "a"), "Security": (406, 128, "a")},
    "bind": {"A Site": (289, 153, "a"), "B Site": (86, 132, "b"),
             "B Exit": (172, 218, "b"), "B Link": (146, 286, "b"), "A Link": (187, 288, "a"),
             "B Short": (140, 256, "b"), "B Fountain": (74, 310, "b"), "B Long": (50, 252, "b"),
             "B Teleporter": (25, 212, "b"), "Garden": (72, 204, "b"), "Elbow": (36, 164, "b"),
             "A Teleporter": (236, 200, "a"), "Lamps": (236, 164, "a"), "A Cubby": (232, 228, "a"),
             "A Short": (263, 258, "a"), "A Lobby": (321, 296, "a"), "A Exit": (378, 250, "a"),
             "A Bath": (342, 206, "a"), "A Tower": (308, 106, "a"), "Defender spawn": (198, 48, "mid"),
             "Side Cave": (234, 350, "mid"), "Attacker spawn": (234, 428, "mid"), "B Hall": (92, 108, "b"),
             "Window": (106, 190, "b")},
    "corrode": {"A Site": (329, 185, "a"), "B Site": (68, 184, "b"),
                "Attacker spawn": (192, 422, "mid"), "B Lobby": (113, 322, "b"), "Mid Bottom": (197, 330, "mid"),
                "A Lobby": (267, 334, "a"), "A Main": (304, 282, "a"), "Mid Stairs": (198, 250, "mid"),
                "Mid Top": (192, 180, "mid"), "A Link": (242, 206, "a"), "Yard": (302, 214, "a"),
                "Pocket": (365, 214, "a"), "A Elbow": (369, 168, "a"), "Crane": (294, 90, "a"),
                "Defender spawn": (190, 58, "mid"), "Arch": (73, 82, "b"), "Tower": (89, 140, "b"),
                "B Link": (143, 186, "b"), "B Main": (65, 250, "b"), "Mid Window": (192, 150, "mid"),
                "B Elbow": (13, 156, "b")},
    "lotus": {"A Site": (451, 120, "a"), "B Site": (220, 194, "b"), "C Site": (38, 213, "c"),
              "Defender spawn": (315, 46, "mid"), "A Top": (418, 82, "a"), "Drop": (478, 82, "a"),
              "A Stairs": (387, 122, "a"), "Hut": (450, 136, "a"), "A Tree": (455, 212, "a"),
              "A Main": (390, 228, "a"), "Rubble": (420, 290, "a"), "Root": (354, 302, "a"),
              "C Gravel": (198, 102, "c"), "A Link": (314, 218, "a"), "B Upper": (272, 158, "b"),
              "B Pillars": (249, 332, "b"), "B Main": (206, 268, "b"), "Hall": (68, 136, "c"),
              "C Link": (162, 164, "c"), "Waterfall": (116, 208, "c"), "C Bend": (10, 240, "c"),
              "C Main": (86, 256, "c"), "Mound": (126, 300, "c"), "Attacker spawn": (261, 414, "mid"),
              "A Lobby": (344, 362, "a"), "C Lobby": (152, 376, "c"),
              "A Door": (434, 240, "a"), "C Door": (154, 272, "c")},
    # Icarus labels A Alley as "B Alley"; it is on the A side.
    "sunset": {"A Site": (341, 174, "a"), "B Site": (19, 191, "b"),
               "B Lobby": (142, 348, "b"), "Mid Bottom": (170, 290, "mid"), "B Main": (79, 290, "b"),
               "B Market": (113, 232, "b"), "Boba": (58, 136, "b"), "Courtyard": (190, 226, "mid"),
               "Mid Tiles": (238, 262, "mid"), "Mid Top": (200, 160, "mid"), "A Lobby": (322, 294, "a"),
               "A Main": (320, 238, "a"), "A Link": (282, 138, "a"), "A Alley": (324, 92, "a"),
               "Elbow": (397, 204, "a"), "Attacker spawn": (222, 428, "mid"), "Defender spawn": (208, 52, "mid")},
    # The last five have no tactics yet; the Sandbox uses them for Cloud9's lost maps.
    "pearl": {"A Site": (405, 146, "a"), "B Site": (87, 191, "b"), "Defender spawn": (266, 44, "mid"),
              "A Flowers": (356, 110, "a"), "A Secret": (394, 92, "a"), "A Dugout": (434, 146, "a"),
              "A Link": (324, 165, "a"), "A Art": (326, 239, "a"), "A Main": (432, 238, "a"),
              "A Restaurant": (349, 315, "a"), "Water": (268, 132, "mid"), "Records": (212, 132, "mid"),
              "Mid Connector": (238, 176, "mid"), "Mid Doors": (240, 256, "mid"),
              "Mid Plaza": (254, 298, "mid"), "Mid Top": (290, 346, "mid"), "Mid Shops": (186, 318, "mid"),
              "B Link": (156, 247, "b"), "B Tunnel": (157, 170, "b"), "B Tower": (131, 188, "b"),
              "B Screen": (36, 177, "b"), "B Hall": (84, 139, "b"), "B Main": (40, 258, "b"),
              "B Ramp": (40, 328, "b"), "B Club": (132, 362, "b"), "Attacker spawn": (250, 425, "mid")},
    "icebox": {"A Site": (343, 144, "a"), "B Site": (68, 197, "b"), "Defender spawn": (220, 89, "mid"),
               "B Snowman": (40, 120, "b"), "B Back": (96, 111, "b"), "B Hut": (155, 124, "b"),
               "B Kitchen": (175, 156, "b"), "B Hall": (134, 165, "b"), "B Snow Pile": (166, 191, "b"),
               "B Orange": (161, 219, "b"), "B Tube": (188, 247, "b"), "B Yellow": (36, 276, "b"),
               "B Green": (137, 276, "b"), "B Cubby": (70, 298, "b"), "B Garage": (160, 324, "b"),
               "Mid Boiler": (220, 166, "mid"), "Mid Pallet": (245, 205, "mid"),
               "Mid Blue": (224, 278, "mid"), "A Rafters": (327, 128, "a"), "A Screen": (276, 164, "a"),
               "A Pipes": (328, 210, "a"), "A Nest": (330, 240, "a"), "A Belt": (343, 285, "a"),
               "Attacker spawn": (252, 347, "mid")},
    "fracture": {"A Site": (436, 241, "a"), "B Site": (50, 239, "b"), "Bridge": (246, 50, "mid"),
                 "A Gate": (331, 50, "a"), "A Dish": (336, 117, "a"), "A Drop": (383, 190, "a"),
                 "A Link": (310, 213, "a"), "A Rope": (296, 307, "a"), "A Door": (347, 342, "a"),
                 "A Hall": (352, 368, "a"), "A Main": (412, 309, "a"), "Defender spawn": (248, 202, "mid"),
                 "B Bench": (170, 129, "b"), "B Arcade": (84, 156, "b"), "B Link": (170, 195, "b"),
                 "B Tower": (29, 208, "b"), "B Generator": (136, 240, "b"), "B Canteen": (172, 271, "b"),
                 "B Main": (55, 323, "b"), "B Tunnel": (112, 332, "b"), "B Tree": (142, 399, "b"),
                 "Attacker spawn": (234, 392, "mid")},
    "split": {"A Site": (438, 159, "a"), "B Site": (78, 152, "b"), "Defender spawn": (222, 53, "mid"),
              "A Screens": (378, 69, "a"), "A Back": (411, 102, "a"), "A Tower": (323, 146, "a"),
              "A Rafters": (356, 145, "a"), "A Ramps": (312, 232, "a"), "A Main": (384, 248, "a"),
              "A Sewer": (330, 320, "a"), "A Lobby": (406, 325, "a"), "Mid Vent": (260, 203, "mid"),
              "Mid Mail": (183, 217, "mid"), "Mid Top": (220, 233, "mid"), "Mid Bottom": (214, 312, "mid"),
              "B Alley": (90, 97, "b"), "B Back": (16, 124, "b"), "B Stairs": (180, 145, "b"),
              "B Rafters": (110, 169, "b"), "B Tower": (146, 203, "b"), "B Garage": (62, 268, "b"),
              "B Link": (137, 324, "b"), "B Lobby": (87, 335, "b"), "Attacker spawn": (214, 424, "mid")},
    "summit": {"A Site": (398, 206, "a"), "B Site": (43, 147, "b"), "Defender spawn": (218, 46, "mid"),
               "A Hall": (282, 113, "a"), "A Art": (343, 124, "a"), "A Cave": (416, 128, "a"),
               "A Garden": (339, 175, "a"), "A Link": (280, 178, "a"), "A Main": (326, 267, "a"),
               "A Lobby": (292, 360, "a"), "Mid Window": (201, 161, "mid"), "Mid Bottom": (188, 206, "mid"),
               "Mid Bend": (256, 236, "mid"), "Mid Fountain": (221, 260, "mid"),
               "Mid Tiles": (148, 282, "mid"), "Mid Top": (220, 323, "mid"), "B Gym": (108, 91, "b"),
               "B Tower": (48, 108, "b"), "B Drop": (16, 119, "b"), "B Trophy": (136, 136, "b"),
               "B Link": (130, 202, "b"), "B Main": (42, 236, "b"), "B Lobby": (104, 315, "b"),
               "Attacker spawn": (205, 416, "mid")},
}
UPPER = {"ascent": {"Heaven", "Window"}}


class Areas:
    """The place each spot of a map belongs to, as drawn in the app."""

    def __init__(self, name):
        area = json.loads((Path(__file__).parent.parent / "src" / "data" / "maps" / "areas" / f"{name}.json").read_text())
        self.names = area["names"]
        self.rows = []
        for times, *runs in area["rows"]:
            row = [place for place, width in zip(runs[::2], runs[1::2]) for _ in range(width)]
            self.rows += [row] * times

    def at(self, x, y):
        """The place at a point in drawing units."""
        row = self.rows[min(max(int(y), 0), len(self.rows) - 1)]
        return self.names[row[min(max(int(x), 0), len(row) - 1)]]
