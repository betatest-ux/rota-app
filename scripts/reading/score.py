"""Compares what was read with what is really on each sample rota. Fails if too little was right."""
import collections
import json
import re
import sys

folder = sys.argv[1]
truth = json.load(open('samples/rotas/truth.json'))
# Their lines are too faint to find.
too_faint = {'thin-photo', 'thin-dim'}
ENOUGH = 0.98
right = total = 0
lost = []


def tidy(text):
    text = re.sub(r'^([A-Z])[l|!]$', r'\1I', text.strip())
    return re.sub(r'\s+', '', text.replace('—', '-').replace('–', '-')).upper()


# Each rota is there three times: as made, photographed at an angle, and in a dim room.
for name, table in ((f'{rota}-{kind}', table) for rota, table in truth.items() for kind in ('clean', 'photo', 'dim')):
    size = open(f'{folder}/{name}.json.size').read()
    if size != f'{len(table)}x{len(table[0])}':
        print(name, 'the table was not found:', size)
        lost.append(name)
        continue
    read = collections.defaultdict(str)
    for box, text in zip(json.load(open(f'{folder}/{name}.json')), json.load(open(f'{folder}/{name}.read.json'))):
        read[box['row'], box['column']] += ' ' + text
    boxes = [(real, read[r, c].strip()) for r, row in enumerate(table) for c, real in enumerate(row)]
    wrong = [pair for pair in boxes if tidy(pair[0]) != tidy(pair[1])]
    right += len(boxes) - len(wrong)
    total += len(boxes)
    print(f'{name}: {len(boxes) - len(wrong)} of {len(boxes)}', wrong[:12])
print(f'TOTAL: {right} of {total}')
if right < total * ENOUGH or set(lost) - too_faint:
    sys.exit('Worse than before')
