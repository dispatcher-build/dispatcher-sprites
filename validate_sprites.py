#!/usr/bin/env python3
"""
Check every sprite in this directory against the sprite format.

Usage:
  python3 validate_sprites.py                      # all sprites, and that index.json lists them
  python3 validate_sprites.py workers/forge.json   # one sprite
  python3 validate_sprites.py --index              # rewrite index.json from the folders
"""

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
KINDS = {"workers": "worker", "bases": "base", "hq": "hq"}
SHAPES = {"box", "roundBox", "cylinder", "cone", "ball", "dome", "ring", "torus", "arch", "vault", "bowl", "wedge", "flag", "beam", "lathe"}
MATS = {"wall", "stone", "accent", "window", "lamp", "lit", "dark", "glass", "clear", "gold", "beam", "smoke"}
ANIMS = {
    "spin": {"speed"},
    "sway": {"speed", "amount"},
    "bob": {"speed", "distance"},
    "pulse": {"speed", "amount"},
    "rise": {"speed", "to"},
    "orbit": {"speed", "radius"},
    "blink": {"speed"},
}
ANIM_OPTIONAL = {"axis", "grow", "duty"}
NODE_KEYS = {"shape", "mat", "points", "top", "sides", "p", "r", "s", "shadow", "when", "minLevel", "maxLevel", "anim", "always", "phase", "repeat", "parts"}
SPEC_KEYS = {"id", "kind", "label", "hint", "group", "author", "stance", "parts", "districts"}
LIMITS = {"worker": (0.75, 1.7, 90), "base": (1.1, 3.6, 160), "hq": (1.1, 4.8, 160), "district": (0.75, 2.2, 90)}
ID = re.compile(r"^[a-z][a-z0-9-]{1,30}$")


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def vector(value):
    return isinstance(value, list) and len(value) == 3 and all(number(v) for v in value)


class Check:
    def __init__(self, path):
        self.path = path
        self.errors = []
        self.count = 0

    def fail(self, where, message):
        self.errors.append(f"{self.path}: {where}: {message}")

    def anim(self, where, anim):
        if not isinstance(anim, dict) or anim.get("type") not in ANIMS:
            return self.fail(where, f"anim type must be one of {sorted(ANIMS)}")
        need = ANIMS[anim["type"]]
        for key in need:
            if key not in anim:
                self.fail(where, f"{anim['type']} needs {key}")
        for key in anim:
            if key != "type" and key not in need and key not in ANIM_OPTIONAL:
                self.fail(where, f"unknown anim key {key}")
        if "axis" in anim and anim["axis"] not in ("x", "y", "z"):
            self.fail(where, "axis must be x, y or z")
        if "to" in anim and not vector(anim["to"]):
            self.fail(where, "to must be [x, y, z]")
        if number(anim.get("speed")) and abs(anim["speed"]) > 20:
            self.fail(where, "speed above 20 flickers; keep it calm")

    def node(self, where, node, reach, copies):
        if not isinstance(node, dict):
            return self.fail(where, "a part must be an object")
        for key in node:
            if key not in NODE_KEYS:
                self.fail(where, f"unknown key {key}")
        has_shape, has_parts = "shape" in node, "parts" in node
        if has_shape == has_parts:
            self.fail(where, "a part has either a shape or parts")
        if has_shape:
            if node["shape"] not in SHAPES:
                self.fail(where, f"shape must be one of {sorted(SHAPES)}")
            if node.get("mat", "wall") not in MATS:
                self.fail(where, f"mat must be one of {sorted(MATS)}")
            if node["shape"] == "lathe":
                points = node.get("points")
                if not isinstance(points, list) or not 2 <= len(points) <= 24 or not all(isinstance(p, list) and len(p) == 2 and all(number(v) for v in p) and p[0] >= 0 for p in points):
                    self.fail(where, "lathe needs 2 to 24 points of [radius, height] with radius at least 0")
        for key in ("p", "r"):
            if key in node and not vector(node[key]):
                self.fail(where, f"{key} must be [x, y, z]")
        if "s" in node and not (number(node["s"]) or vector(node["s"])):
            self.fail(where, "s must be a number or [x, y, z]")
        if "when" in node and node["when"] not in ("working", "idle"):
            self.fail(where, "when must be working or idle")
        if "sides" in node and not (number(node["sides"]) and 3 <= node["sides"] <= 32):
            self.fail(where, "sides must be 3 to 32")
        repeat = node.get("repeat")
        if repeat is not None:
            if not isinstance(repeat, dict) or not number(repeat.get("count")) or not 1 <= repeat["count"] <= 24:
                self.fail(where, "repeat needs a count from 1 to 24")
            else:
                copies *= int(repeat["count"])
            if isinstance(repeat, dict) and "step" in repeat and not vector(repeat["step"]):
                self.fail(where, "repeat step must be [x, y, z]")
        anims = node.get("anim")
        if anims is not None:
            for anim in anims if isinstance(anims, list) else [anims]:
                self.anim(where, anim)
        if vector(node.get("p")):
            x, y, z = node["p"]
            if (x * x + z * z) ** 0.5 > reach[0] or y > reach[1] or y < -1.2:
                self.fail(where, f"position {node['p']} is outside the tile (radius {reach[0]}, height {reach[1]})")
        if has_shape:
            self.count += copies
        for i, child in enumerate(node.get("parts") or []):
            self.node(f"{where}.parts[{i}]", child, reach, copies)

    def nodes(self, where, nodes, kind):
        if not isinstance(nodes, list) or not nodes:
            return self.fail(where, "needs a list of parts")
        self.count = 0
        radius, height, most = LIMITS[kind]
        for i, node in enumerate(nodes):
            self.node(f"{where}[{i}]", node, (radius, height), 1)
        if self.count > most:
            self.fail(where, f"{self.count} meshes, the limit is {most}")

    def spec(self, spec, folder):
        kind = KINDS.get(folder)
        for key in spec:
            if key not in SPEC_KEYS:
                self.fail("sprite", f"unknown key {key}")
        if not isinstance(spec.get("id"), str) or not ID.match(spec["id"]):
            self.fail("id", "lowercase letters, digits and dashes, 2 to 31 characters")
        elif spec["id"] != Path(self.path).stem:
            self.fail("id", "must match the file name")
        if spec.get("kind") != kind:
            self.fail("kind", f"sprites in {folder}/ have kind {kind}")
        for key, most in (("label", 24), ("hint", 70)):
            if not isinstance(spec.get(key), str) or not 2 <= len(spec[key]) <= most:
                self.fail(key, f"needs 2 to {most} characters")
        if kind:
            self.nodes("parts", spec.get("parts"), kind)
        if kind == "hq":
            districts = spec.get("districts")
            if not isinstance(districts, list) or not 1 <= len(districts) <= 6:
                self.fail("districts", "an HQ needs 1 to 6 districts")
            else:
                for i, district in enumerate(districts):
                    self.nodes(f"districts[{i}]", district, "district")
        elif "districts" in spec:
            self.fail("districts", "only an HQ has districts")
        stance = spec.get("stance")
        if stance is not None and not (isinstance(stance, dict) and all(number(stance.get(k)) and 0.5 <= stance[k] <= 1.8 for k in ("standing", "docked", "width"))):
            self.fail("stance", "needs standing, docked and width between 0.5 and 1.8")


def listing():
    return {folder: sorted(p.name for p in (HERE / folder).glob("*.json")) for folder in KINDS}


def main() -> int:
    if sys.argv[1:] == ["--index"]:
        (HERE / "index.json").write_text(json.dumps(listing(), indent=2) + "\n")
        print("index.json written")
        return 0
    targets = [HERE / arg for arg in sys.argv[1:]] or sorted(p for folder in KINDS for p in (HERE / folder).glob("*.json"))
    errors = []
    if not sys.argv[1:]:
        try:
            listed = json.loads((HERE / "index.json").read_text())
        except (OSError, json.JSONDecodeError):
            listed = None
        if listed != listing():
            errors.append("index.json is out of date: run python3 validate_sprites.py --index")
    for path in targets:
        check = Check(str(path.relative_to(HERE)))
        try:
            spec = json.loads(path.read_text())
        except (OSError, json.JSONDecodeError) as error:
            errors.append(f"{check.path}: {error}")
            continue
        check.spec(spec, path.parent.name)
        errors.extend(check.errors)
    for error in errors:
        print(error)
    print(f"{len(targets)} sprites checked, {len(errors)} problems")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
