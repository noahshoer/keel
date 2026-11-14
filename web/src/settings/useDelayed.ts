// True once `ms` have passed since the component mounted: a loading state that
// only shows when loading is slow enough to notice.
import { useEffect, useState } from "react";

export function useDelayed(ms: number): boolean {
  const [due, setDue] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDue(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return due;
}
