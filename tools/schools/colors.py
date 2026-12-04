"""School color words -> hex. Used for 'Black & Gold', 'Navy/Gold', 'Royal Blue and White' and similar."""
import re

# Longest names first so 'royal blue' wins over 'blue'. Shades follow common US school / uniform usage.
NAMES = {
    'columbia blue': '#9bc4e2', 'carolina blue': '#7bafd4', 'powder blue': '#a9c9e6', 'light blue': '#8ab8e6', 'sky blue': '#6cace4',
    'baby blue': '#89cff0', 'royal blue': '#1f4fbf', 'navy blue': '#1d2c5e', 'dark blue': '#1d2c5e', 'columbia': '#9bc4e2',
    'kelly green': '#12893f', 'forest green': '#1f5c3a', 'hunter green': '#2b5b3a', 'dark green': '#1f5c3a', 'lime green': '#6cc24a',
    'vegas gold': '#c5b358', 'old gold': '#cfb53b', 'athletic gold': '#ffb81c', 'metallic gold': '#d4af37', 'gold': '#f2b51c',
    'scarlet': '#c8102e', 'crimson': '#9e1b32', 'cardinal': '#9e1b32', 'maroon': '#6e1a2a', 'garnet': '#73000a', 'burgundy': '#6d1f2b',
    'wine': '#722f37', 'red': '#d11f2e', 'orange': '#f26b1d', 'burnt orange': '#bf5700', 'texas orange': '#bf5700',
    'yellow': '#ffd100', 'navy': '#1d2c5e', 'royal': '#1f4fbf', 'blue': '#1f4fbf', 'teal': '#0f8a8a', 'aqua': '#00a3ad',
    'turquoise': '#30b5b0', 'green': '#1f7a3f', 'purple': '#4b2a7b', 'violet': '#5c3c92', 'lavender': '#a48bc4', 'black': '#201e1d',
    'white': '#ffffff', 'silver': '#a7a9ac', 'gray': '#8a8d8f', 'grey': '#8a8d8f', 'charcoal': '#4a4a4a', 'brown': '#5c3a21',
    'tan': '#c8a26b', 'khaki': '#b9a67a', 'cream': '#f1e6c8', 'pink': '#e85fa4', 'copper': '#b87333', 'bronze': '#a97142',
    'vegas': '#c5b358', 'cardinal red': '#9e1b32', 'kelly': '#12893f', 'forest': '#1f5c3a', 'hunter': '#2b5b3a',
}
ORDER = sorted((k for k in NAMES if NAMES[k]), key=len, reverse=True)
HEX = re.compile(r'#?\b([0-9a-fA-F]{6})\b')


def to_hex(text, limit=3):
    """Colors in reading order: explicit #hex codes first (from color-box templates), else color words."""
    s = (text or '').lower()
    boxes = []
    for m in re.finditer(r'(?:color box|colorbox|colour box|legend inline|color|colour)\s*\|\s*#?([0-9a-f]{6})', s):
        h = '#' + m.group(1)
        if h not in boxes:
            boxes.append(h)
    words_only = re.sub(r'\{\{[^{}]*\}\}', ' ', s)          # the words, without the swatch templates
    found = []
    for name in ORDER:
        for m in re.finditer(r'(?<![a-z])' + re.escape(name) + r'(?![a-z])', words_only):
            if not any(a <= m.start() < b or a < m.end() <= b for a, b, _ in found):
                found.append((m.start(), m.end(), NAMES[name]))
    named = []
    for _, _, h in sorted(found):
        if h not in named:
            named.append(h)
    # exact swatches win, unless the article named more colors than it drew ("Black and gold" with one gold swatch)
    out = boxes if boxes and len(boxes) >= len(named) else (named or boxes)
    return out[:limit]
