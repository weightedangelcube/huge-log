export const USER_AGENT = "huge-log/0.0.0 (contact@angelcube.dev)"

export enum Timeframe {
    ThisMonth,
    ThisYear,
    AllTime
}

export function normalizeTitle(s: string) {
	return s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()
}

export function computeTimeframe(timeframe: Timeframe, timezone?: Temporal.TimeZoneLike) {
    const now = Temporal.Now.zonedDateTimeISO(timezone)

    let startTime = -Infinity
    let endTime = Infinity

    if (timeframe != Timeframe.AllTime) {
        let start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime
        switch (timeframe) {
            case Timeframe.ThisMonth:
                start = now.with({ day: 1 }).startOfDay();
                end = start.add({ months: 1 });
                break	
            case Timeframe.ThisYear:
                start = now.with({ day: 1, month: 1 }).startOfDay();
                end = start.add({ years: 1 });
                break
        }

        startTime = Math.floor(start.epochMilliseconds / 1000)
        endTime = Math.floor(end.epochMilliseconds / 1000)
    }

    return {startTime, endTime}
}