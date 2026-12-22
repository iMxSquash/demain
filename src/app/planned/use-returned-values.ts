import { useState } from "react";

/**
 * The values a form shows: those its last action sent back, or the initial ones. `resultCount` is
 * the key that remounts the controls after each result: the automatic form reset sends the native
 * ones back to their first state, and React does not re-apply an unchanged value. Both change
 * together, since the action state reaches the page later: controls remounted before it would start
 * from the values before the submit.
 */
export function useReturnedValues<Values>(initialValues: Values) {
  const [result, setResult] = useState<{ count: number; returned: Values | undefined }>({
    count: 0,
    returned: undefined,
  });

  return {
    resultCount: result.count,
    values: result.returned ?? initialValues,
    keepReturned: (returned: Values | undefined) =>
      setResult((last) => ({ count: last.count + 1, returned })),
  };
}
