#!/usr/bin/env python3
"""Makes assets/fonts/CalendarIcons.ttf and src/ui/icon-glyphs.json from Material Design Icons.

Usage: pip install fonttools; npm pack @mdi/font; unpack it, then
       python3 scripts/make-icons.py path/to/package

Only the icons listed here are kept, which takes the font from 1.3 MB to about 40 KB.
Names on the left are saved in rotas, so never rename or remove one. Adding is fine.
The words people see are in src/i18n.
"""

import json
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

# For shifts, jobs and appointments.
SHIFT = """
sunrise=weather-sunset-up sun=weather-sunny sunset=weather-sunset-down night=weather-night
moon=moon-waning-crescent sleep=sleep bed=bed home=home building=office-building hospital=hospital-building
phone=phone training=school people=account-group person=account handover=account-switch
care=hand-heart medical=medical-bag medicine=pill injection=needle stethoscope=stethoscope
wheelchair=wheelchair-accessibility cane=human-cane hearing=ear-hearing brain=brain tooth=tooth-outline
glasses=glasses first_aid=hospital-box bath=bathtub shower=shower laundry=washing-machine cleaning=broom
cooking=pot-steam food=food meal=silverware-fork-knife coffee=coffee sofa=sofa door=door key=key
shield=shield-check repairs=wrench paperwork=clipboard-text checks=clipboard-check report=file-document-outline
computer=laptop video=video money=currency-gbp work=briefcase car=car bus=bus train=train bicycle=bicycle
walking=walk plane=airplane holiday=beach suitcase=bag-suitcase sick=thermometer heart=heart star=star flag=flag
bell=bell alarm=alarm clock=clock-outline calendar=calendar gift=gift cake=cake-variant party=party-popper
child=baby-carriage pet=paw shopping=cart music=music book=book-open-variant game=gamepad-variant
dumbbell=dumbbell running=run swimming=swim football=soccer spa=spa prayer=hands-pray church=church
mosque=mosque garden=flower tree=tree leaf=leaf snow=snowflake fire=fire lightning=lightning-bolt idea=lightbulb
camera=camera paint=palette smile=emoticon-happy-outline swap=swap-horizontal question=help-circle
pin=map-marker lock=lock
"""
# For buttons and tabs.
BUTTONS = """
add=plus minus=minus check=check close=close bin=delete edit=pencil undo=undo redo=redo search=magnify
brush=brush rubber=eraser copy=content-copy settings=cog left=chevron-left right=chevron-right
down=chevron-down up=chevron-up more=dots-horizontal month=calendar-month week=view-week
list=format-list-bulleted select=select-multiple warning=alert info=information note=note-text
picture=image outside=open-in-new share=share-variant backup=backup-restore chart=chart-bar
hidden=eye-off shown=eye bank=bank
"""

package = Path(sys.argv[1])
root = Path(__file__).resolve().parent.parent
css = (package / "css/materialdesignicons.css").read_text()
codes = dict(re.findall(r'\.mdi-([a-z0-9-]+)::before \{\s*content: "\\([0-9A-F]+)"', css))


def glyphs(names: str) -> dict[str, int]:
    return {ours: int(codes[theirs], 16) for ours, theirs in (n.split("=") for n in names.split())}


shift, buttons = glyphs(SHIFT), glyphs(BUTTONS)
assert not shift.keys() & buttons.keys()
font = TTFont(package / "fonts/materialdesignicons-webfont.ttf")
subsetter = subset.Subsetter(subset.Options(glyph_names=False, notdef_outline=True))
subsetter.populate(unicodes=[*shift.values(), *buttons.values()])
subsetter.subset(font)
for record in font["name"].names:
    if record.nameID in (1, 4, 6, 16):
        record.string = "CalendarIcons"
font.save(root / "assets/fonts/CalendarIcons.ttf")
(root / "src/ui/icon-glyphs.json").write_text(
    json.dumps({"shift": shift, "buttons": buttons}, indent=2) + "\n"
)
print(len(shift), "shift icons,", len(buttons), "button icons")
