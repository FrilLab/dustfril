/** The words people know from their own system. */
export function revealLabel(userAgent = navigator.userAgent) {
  if (userAgent.includes('Macintosh')) {
    return 'Show in Finder';
  }
  return userAgent.includes('Windows') ? 'Show in File Explorer' : 'Show in file manager';
}

export function shortcutLabel(key: string, userAgent = navigator.userAgent) {
  return userAgent.includes('Macintosh') ? `⌘${key}` : `Ctrl+${key}`;
}

/** Named after what people come for. Only macOS lists the installed applications. */
export function relatedFilesLabel(userAgent = navigator.userAgent) {
  return userAgent.includes('Macintosh') ? 'Delete Apps' : 'Related Files';
}
