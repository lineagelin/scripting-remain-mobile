"""Build a local Scripting ZIP. Use --next only for a new release."""
import argparse
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent


def sources(entry):
    pending = [ROOT / entry, ROOT / 'widget.tsx', ROOT / 'app_intents.tsx']
    seen = set()
    while pending:
        path = pending.pop().resolve()
        if path in seen:
            continue
        path.relative_to(ROOT)
        seen.add(path)
        for name in re.findall(r"""\bfrom\s+['"](\.[^'"]+)['"]""", path.read_text(encoding='utf-8')):
            module = path.parent / name
            ts = module.with_suffix('.ts')
            pending.append(ts if ts.is_file() else module.with_suffix('.tsx'))
    return sorted(seen)


def build(bump):
    manifest = ROOT / 'script.json'
    meta = json.loads(manifest.read_text(encoding='utf-8'))
    if bump:
        prefix, patch = meta['version'].rsplit('.', 1)
        meta['version'] = f'{prefix}.{int(patch) + 1}'
    config = json.dumps(meta, ensure_ascii=False, indent=2) + '\n'
    output = ROOT.parent / f"remain-mobile-{meta['version']}.zip"
    files = sources(meta['entry']) + [ROOT / 'LICENSE', ROOT / 'README.md']
    files += sorted((ROOT / 'assets').glob('*.png'))
    with ZipFile(output, 'x', ZIP_DEFLATED) as archive:
        archive.writestr('script.json', config)
        for path in files:
            archive.write(path, path.relative_to(ROOT))
    with ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise ValueError('Invalid ZIP')
    if bump:
        manifest.write_bytes(config.encode('utf-8'))
    print(output.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--next', action='store_true', help='Increment the patch version')
    build(parser.parse_args().next)
