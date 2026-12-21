#!/usr/bin/env python3
"""Update or check the release version in the package manifests."""
import argparse
import json
from pathlib import Path
import re
import sys

VERSION = re.compile(r'[0-9]+\.[0-9]+\.[0-9]+(?:(?:a|b|rc)[0-9]+|\.dev[0-9]+)?\Z')


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f'duplicate key: {key}')
        result[key] = value
    return result


def replacements(text, paths, version):
    data = json.loads(text, object_pairs_hook=unique_object)
    for path in paths:
        value = data
        for key in path:
            if not isinstance(value, dict) or key not in value:
                raise ValueError(f'missing field: {".".join(path)}')
            value = value[key]
        if not isinstance(value, str):
            raise ValueError(f'field must be a string: {".".join(path)}')

    decoder = json.JSONDecoder()
    spans = {}

    def whitespace(pos):
        while pos < len(text) and text[pos] in ' \t\r\n':
            pos += 1
        return pos

    def walk(pos, path):
        pos = whitespace(pos)
        if text[pos] == '{':
            pos = whitespace(pos + 1)
            while text[pos] != '}':
                key, pos = decoder.raw_decode(text, pos)
                pos = whitespace(pos)
                pos = walk(pos + 1, path + (key,))
                pos = whitespace(pos)
                if text[pos] == ',':
                    pos = whitespace(pos + 1)
                else:
                    break
            return pos + 1
        if text[pos] == '[':
            pos = whitespace(pos + 1)
            while text[pos] != ']':
                pos = whitespace(walk(pos, path + (None,)))
                if text[pos] == ',':
                    pos = whitespace(pos + 1)
                else:
                    break
            return pos + 1
        value, end = decoder.raw_decode(text, pos)
        if path in paths:
            spans[path] = (pos, end, value)
        return end

    walk(0, ())
    for start, end, value in sorted(spans.values(), reverse=True):
        if value != version:
            text = text[:start] + json.dumps(version) + text[end:]
    if len(spans) != len(paths):
        raise ValueError('could not locate version fields')
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('version')
    args = parser.parse_args()
    if not VERSION.fullmatch(args.version):
        parser.error('invalid release version')
    files = [(Path('package.json'), [('version',)]),
             (Path('package-lock.json'), [('version',), ('packages', '', 'version')])]
    try:
        changes = []
        for path, fields in files:
            with path.open('r', encoding='utf-8', newline='') as stream:
                original = stream.read()
            updated = replacements(original, fields, args.version)
            json.loads(updated, object_pairs_hook=unique_object)
            changes.append((path, original, updated))
        if args.check:
            if any(original != updated for _, original, updated in changes):
                raise ValueError('manifest versions do not match target')
        else:
            for path, original, updated in changes:
                if original != updated:
                    with path.open('w', encoding='utf-8', newline='') as stream:
                        stream.write(updated)
    except (OSError, ValueError) as exc:
        print(f'bump_version: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
