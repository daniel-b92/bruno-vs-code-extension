/**
 * Splits a URL into the part before the fragment and the fragment itself (including the `#`).
 * The fragment is empty if the URL has none. A `?` after the `#` belongs to the fragment,
 * so it does not start the query params.
 */
export function splitUrlFragment(url: string) {
    const fragmentIndex = url.indexOf("#");

    return fragmentIndex < 0
        ? { urlWithoutFragment: url, fragment: "" }
        : {
              urlWithoutFragment: url.substring(0, fragmentIndex),
              fragment: url.substring(fragmentIndex),
          };
}
