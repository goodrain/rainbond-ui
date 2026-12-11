// Shared by every visual level; disabled entries never receive keyboard focus.
export function nextEnabledTab(items, value, key) {
  const enabled = items.filter((item) => !item.disabled);
  if (!enabled.length) return null;
  if (key === 'Home') return enabled[0];
  if (key === 'End') return enabled[enabled.length - 1];
  const index = enabled.findIndex((item) => item.value === value);
  if (index < 0) return enabled[0];
  return enabled[
    (index + (key === 'ArrowLeft' ? enabled.length - 1 : 1)) % enabled.length
  ];
}
