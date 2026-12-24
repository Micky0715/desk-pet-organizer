'use strict';

// Electron screen and BrowserWindow coordinates are both in device-independent
// pixels. Never feed positions reported by the moving web page back into them.
const SIZE = { width: 220, height: 250 };

function inside(point, area, size = SIZE) {
  const axis = (value, from, available, length) =>
    Math.max(from, Math.min(Math.round(value), from + Math.max(0, available - length)));
  return {
    x: axis(point.x, area.x, area.width, size.width),
    y: axis(point.y, area.y, area.height, size.height),
  };
}

function visiblePosition(screen, saved, size = SIZE) {
  if (saved && [saved.x, saved.y].every(v => Number.isFinite(v) && Math.abs(v) < 1e7)) {
    const rect = { x: Math.round(saved.x), y: Math.round(saved.y), width: size.width, height: size.height };
    const area = screen.getDisplayMatching(rect).workArea;
    // Invalid positions left by a disconnected monitor or by an old drag
    // should be easy to find again on the primary monitor.
    if (rect.x + size.width > area.x && rect.x < area.x + area.width &&
        rect.y + size.height > area.y && rect.y < area.y + area.height) {
      return inside(rect, area, size);
    }
  }
  const area = screen.getPrimaryDisplay().workArea;
  return inside({
    x: area.x + area.width - size.width - 40,
    y: area.y + area.height - size.height - 60,
  }, area, size);
}

function startDrag(bounds, cursor, grip = cursor) {
  // Fractional scaling can round a client offset and a screen coordinate
  // in opposite directions. Trust the native axis when the two agree to
  // within one DIP. For a fast flick the earlier local grip is authoritative.
  const start = {
    x: Math.abs(cursor.x-grip.x)<=1 ? cursor.x : grip.x,
    y: Math.abs(cursor.y-grip.y)<=1 ? cursor.y : grip.y,
  };
  return { x: bounds.x, y: bounds.y, start, last: start, moved: false };
}

function dragPosition(drag, cursor, screen, size = SIZE) {
  if (drag.last.x === cursor.x && drag.last.y === cursor.y) return null;
  drag.last = cursor;
  const dx = cursor.x - drag.start.x;
  const dy = cursor.y - drag.start.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return null;
  drag.moved = true;
  return inside({ x: drag.x + dx, y: drag.y + dy }, screen.getDisplayNearestPoint(cursor).workArea, size);
}

module.exports = { SIZE, visiblePosition, startDrag, dragPosition };
