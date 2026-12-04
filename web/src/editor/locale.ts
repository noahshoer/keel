// What the device says about itself, as the pickers need it. Which day the
// calendar starts on is keel-core's call (`weekStartDay`); this only reports.

type WeekInfo = { firstDay?: number } | undefined;
type LocaleWithWeek = Intl.Locale & { getWeekInfo?: () => WeekInfo; weekInfo?: WeekInfo };

/**
 * The region's first day of the week as Intl reports it, 1 (Monday) … 7
 * (Sunday); 7 without week info, as the Dioxus app read it.
 */
export function regionFirstDay(): number {
  try {
    const l = new Intl.Locale(navigator.language || "en-US") as LocaleWithWeek;
    return (l.getWeekInfo ? l.getWeekInfo() : l.weekInfo)?.firstDay ?? 7;
  } catch {
    return 7;
  }
}
