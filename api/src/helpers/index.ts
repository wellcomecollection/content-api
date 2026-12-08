export const ifDefined = <T, R>(
  maybeParam: T | undefined,
  func: (param: T) => R
): R | undefined => (maybeParam !== undefined ? func(maybeParam) : undefined);

export const isNotUndefined = <T>(val: T | undefined): val is T =>
  val !== undefined;

export const pick = <T extends object, K extends keyof T>(
  obj: T,
  keys: K[]
): Pick<T, K> =>
  Object.fromEntries(
    keys.filter(key => key in obj).map(key => [key, obj[key]])
  ) as Pick<T, K>;
