/**
 * Whether Core names a command, and not a place in an application such as
 * `Android Studio > Device Manager` or a sentence such as `Finder, because …`.
 * Those start with a capital letter, and the names of the tools never do.
 */
export function isCommand(action: string) {
  return /^[a-z]/.test(action) && !action.includes(' > ');
}
