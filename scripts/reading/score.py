"""Compares what was read with what is really on each sample rota."""
import collections
import json
import re
import sys

folder = sys.argv[1]
truth = json.load(open('samples/rotas/truth.json'))
totals = collections.defaultdict(lambda: [0, 0])


def tidy(text):
    text = re.sub(r'^Shift: ?', '', text)
    text = re.sub(r'^([A-Z])[l|!]$', r'\1I', text.strip())
    return re.sub(r'\s+', '', text.replace('—', '-').replace('–', '-')).upper()


# Each rota is there three times: as made, photographed at an angle, and in a dim room.
for name, table in ((f'{rota}-{kind}', table) for rota, table in truth.items() for kind in ('clean', 'photo', 'dim')):
    boxes = json.load(open(f'{folder}/{name}.json'))
    size = open(f'{folder}/{name}.json.size').read()
    if size != f'{len(table)}x{len(table[0])}':
        print(name, 'the table was not found:', size)
        continue
    for way, texts in json.load(open(f'{folder}/{name}.read.json')).items():
        read = collections.defaultdict(str)
        for box, text in zip(boxes, texts):
            read[box['row'], box['column']] += ' ' + re.sub(r'^Shift: ?', '', text)
        wrong = []
        for r, row in enumerate(table):
            for c, real in enumerate(row):
                totals[way][1] += 1
                if tidy(real) == tidy(read[r, c]):
                    totals[way][0] += 1
                else:
                    wrong.append((real, read[r, c].strip()))
        print(f'{name} {way}: {len(table) * len(table[0]) - len(wrong)} of {len(table) * len(table[0])}', wrong[:12])
for way, (right, all_) in totals.items():
    print(f'TOTAL {way}: {right} of {all_}')
