import { retry } from "@std/async/retry"
import { buildArtistCredit, mbSearchRecording } from "./mb.ts"
import { normalizeTitle } from "./utils.ts"

export interface TrackData {
	inserted_at: number
	listened_at: number
	recording_msid: string
	track_metadata: TrackMetadata
}

export interface TrackMetadata {
	track_name: string
	artist_name: string
	release_name?: string
	additional_info: AdditionalInfo
	mbid_mapping?: MBIDMapping
}

export interface AdditionalInfo {
	duration?: number
	duration_ms?: number
	recording_mbid?: string
	release_mbid?: string
}

export interface MBIDMapping {
	recording_name: string
	recording_mbid: string
	release_mbid?: string
	artist_mbids: string[]
	artists: LBArtistCredit[]
}

export interface LBArtistCredit {
	artist_credit_name: string
	join_phrase: string
	artist_mbid: string
}

export function parseListenFiles(path: string) {
	let data: TrackData[] = []
	for (const file of Deno.readDirSync(path)) {
		if (file.name.endsWith(".jsonl")) {
			const lines = Deno.readTextFileSync(`${path}/${file.name}`)
			const obj = lines.split(/\r?\n/).filter((line) => line.trim() !== "").map((line) => JSON.parse(line))
			data = data.concat(obj)
		}
	}
	return data
}

export async function manualMapListens(listens: TrackData[]) {
	const mbidMappings = new Map<
		string,
		{
			recording_name: string
			recording_mbid: string
			release_mbid?: string
			artist_mbids: string[]
			artists: { artist_credit_name: string; join_phrase: string; artist_mbid: string }[]
		}
	>()

	for (const listen of listens) {
		if (listen.track_metadata.mbid_mapping == null) {
			if (mbidMappings.has(listen.recording_msid)) continue

			const duration = listen.track_metadata.additional_info.duration_ms ??
				(listen.track_metadata.additional_info.duration != null
					? listen.track_metadata.additional_info.duration * 1000
					: undefined)

			if (listen.track_metadata.additional_info.recording_mbid != null) {
				const mbid = listen.track_metadata.additional_info.recording_mbid
				console.log(
					`Filling linked ${mbid} for ${listen.track_metadata.track_name} by ${listen.track_metadata.artist_name}`,
				)

				const recording = await retry(async () => await mbSearchRecording(`rid:${mbid}`, false, duration), {
					multiplier: 2,
					maxTimeout: 60000,
					maxAttempts: 5,
					minTimeout: 100,
					jitter: 1,
				}).then((recordings) => recordings[0])

				const release = recording.releases?.find((release: { title: string }) =>
					release.title === listen.track_metadata.release_name
				)

				mbidMappings.set(listen.recording_msid, {
					recording_name: recording.title,
					recording_mbid: recording.id,
					release_mbid: release ? release.id : undefined,
					artist_mbids: recording["artist-credit"].map((credit) => credit.artist.id),
					artists: recording["artist-credit"].map((credit) => {
						return {
							artist_credit_name: credit.name,
							join_phrase: credit.joinphrase,
							artist_mbid: credit.artist.id,
						}
					}),
				})

				continue
			}

			console.info(
				`Link listen ${listen.track_metadata.track_name} by ${listen.track_metadata.artist_name} (msid ${listen.recording_msid})`,
			)

			const query = [
				listen.track_metadata.track_name,
				listen.track_metadata.artist_name,
				listen.track_metadata.release_name || "",
			].join(" ").toLowerCase()

			const lookup = await retry(async () => await mbSearchRecording(encodeURIComponent(query), true, duration), {
				multiplier: 2,
				maxTimeout: 60000,
				maxAttempts: 50,
				minTimeout: 100,
				jitter: 1,
				// isRetriable: (err) => (err.status >= 500),
			})

			for (const recording of lookup) {
				const release = recording.releases?.find((release: { title: string }) =>
					release.title === listen.track_metadata.release_name
				)

				const isNameMatch = normalizeTitle(recording.title) == normalizeTitle(listen.track_metadata.track_name)
				const isArtistMatch = normalizeTitle(buildArtistCredit(recording["artist-credit"])) ==
					normalizeTitle(listen.track_metadata.artist_name)

				if (isArtistMatch && isNameMatch) {
					console.log(
						`Auto-accepting ${recording.title} by ${
							buildArtistCredit(recording["artist-credit"])
						} (mbid ${recording.id})`,
					)

					mbidMappings.set(listen.recording_msid, {
						recording_name: recording.title,
						recording_mbid: recording.id,
						release_mbid: release ? release.id : undefined,
						artist_mbids: recording["artist-credit"].map((credit) => credit.artist.id),
						artists: recording["artist-credit"].map((credit) => {
							return {
								artist_credit_name: credit.name,
								join_phrase: credit.joinphrase,
								artist_mbid: credit.artist.id,
							}
						}),
					})
					break
				}

				let input: string | undefined
				do {
					input = prompt(
						`Accept ${recording.title} by ${
							buildArtistCredit(recording["artist-credit"])
						} (mbid ${recording.id})? (y/n/skip/exit)`,
					)?.toLowerCase()
				} while (input != "y" && input != "n" && input != "skip" && input != "exit")

				if (input == "y") {
					mbidMappings.set(listen.recording_msid, {
						recording_name: recording.title,
						recording_mbid: recording.id,
						release_mbid: release ? release.id : undefined,
						artist_mbids: recording["artist-credit"].map((credit) => credit.artist.id),
						artists: recording["artist-credit"].map((credit) => {
							return {
								artist_credit_name: credit.name,
								join_phrase: credit.joinphrase,
								artist_mbid: credit.artist.id,
							}
						}),
					})
					break
				} else if (input == "skip") {
					break
				} else if (input == "exit") {
					Deno.exit(0)
				}
			}
		}
	}

	return listens.map((listen) => {
		const mbidMapping = mbidMappings.get(listen.recording_msid)

		if (!mbidMapping) {
			return listen
		}

		return { ...listen, track_metadata: { ...listen.track_metadata, mbid_mapping: mbidMapping } }
	})
}
