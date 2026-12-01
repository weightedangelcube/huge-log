export const USER_AGENT = "huge-log/0.0.0 (contact@angelcube.dev)"

const TIMEFRAMES = ["year", "month", "all"] as const
export type Timeframe = (typeof TIMEFRAMES)[number]

function isTimeframe(value: unknown): value is Timeframe {
	return typeof value === "string" && TIMEFRAMES.includes(value as Timeframe)
}

export function parseTimeframe(value: unknown): Timeframe {
	return isTimeframe(value) ? value : "all"
}

export function computeTimeframe(timeframe: Timeframe, timezone?: Temporal.TimeZoneLike) {
	const now = Temporal.Now.zonedDateTimeISO(timezone)

	let startTime = -Infinity
	let endTime = Infinity

	if (timeframe != "all") {
		let start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime
		switch (timeframe) {
			case "month":
				start = now.with({ day: 1 }).startOfDay()
				end = start.add({ months: 1 })
				break
			case "year":
				start = now.with({ day: 1, month: 1 }).startOfDay()
				end = start.add({ years: 1 })
				break
		}

		startTime = Math.floor(start.epochMilliseconds / 1000)
		endTime = Math.floor(end.epochMilliseconds / 1000)
	}

	return { startTime, endTime }
}

export function normalizeTitle(s: string) {
	return s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()
}
