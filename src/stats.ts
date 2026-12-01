import { retry } from "@std/async/retry"
import { TrackData } from "./lb.ts"
import { mbLookup, mbSearchArtist, mbSearchRecording } from "./mb.ts"
import { computeTimeframe, Timeframe } from "./utils.ts"

export async function topArtists(
	listens: TrackData[],
	timeframe: Timeframe = "all",
	timezone?: Temporal.TimeZoneLike,
) {
	const { startTime, endTime } = computeTimeframe(timeframe, timezone)

	const counts = new Map<string, number>()
	for (const listen of listens) {
		if (listen.listened_at < startTime || listen.listened_at >= endTime) continue

		if (listen.track_metadata.mbid_mapping != null) {
			for (const mbid of listen.track_metadata.mbid_mapping?.artist_mbids) {
				counts.set(mbid, (counts.get(mbid) ?? 0) + 1)
			}
		}
	}

	const sorted = Array.from(counts.entries())
		.map(([mbid, count]) => ({ mbid, count }))
		.sort((a, b) => (b.count - a.count))

	return await Promise.all(
		sorted.slice(0, 25).map(async ({ mbid, count }) => {
			const canonID = await retry(() => mbLookup(mbid, "artist")).then((data) => data.id)

			const artist = await retry(() => mbSearchArtist(`arid:${canonID}`, false), {
				maxAttempts: 10,
			}).then((artists) => artists[0])
			return { artist, count }
		}),
	)
}

export async function topTracks(
	listens: TrackData[],
	timeframe: Timeframe = "all",
	timezone?: Temporal.TimeZoneLike,
) {
	const { startTime, endTime } = computeTimeframe(timeframe, timezone)

	const counts = new Map<string, number>()
	for (const listen of listens) {
		if (listen.listened_at < startTime || listen.listened_at >= endTime) continue

		if (listen.track_metadata.mbid_mapping != null) {
			counts.set(
				listen.track_metadata.mbid_mapping.recording_mbid,
				(counts.get(listen.track_metadata.mbid_mapping.recording_mbid) ?? 0) + 1,
			)
		}
	}

	const sorted = Array.from(counts.entries())
		.map(([mbid, count]) => ({ mbid, count }))
		.sort((a, b) => (b.count - a.count))

	return await Promise.all(
		sorted.slice(0, 25).map(async ({ mbid, count }) => {
			const canonID = await retry(() => mbLookup(mbid, "recording"), {
				maxAttempts: 10,
			}).then((data) => data.id)

			const recording = await retry(() => mbSearchRecording(`rid:${canonID}`, false), {
				maxAttempts: 10,
			}).then((recordings) => recordings[0])

			return { recording, count }
		}),
	)
}
