// Links that leave this site open in a new tab.
export const isExternal = (href) => /^https?:/.test(href ?? '');

export const external = (href) =>
  isExternal(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
