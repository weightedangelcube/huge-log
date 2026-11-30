import { retry } from "@std/async/retry"

const USER_AGENT = "huge-log/0.0.0 (contact@angelcube.dev)"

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
	mbid_mapping?: MbidMapping
}

export interface AdditionalInfo {
	duration?: number
	duration_ms?: number
}

export interface MbidMapping {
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

export interface MBArtistCredit {
	name: string
	joinphrase: string
	artist: { id: string }
}

export interface MBData {
	id: string
	"artist-credit-id": string
	title: string
	length: number
	"artist-credit": MBArtistCredit[]
	"first-release-date": Date
	releases: { id: string; title: string }[]
}

async function mergeFiles(path: string) {
	let data: TrackData[] = []
	for await (const file of Deno.readDir(path)) {
		if (file.name.endsWith(".jsonl")) {
			const lines = await Deno.readTextFile(`${path}/${file.name}`)
			const obj = lines.split(/\r?\n/).filter((line) => line.trim() !== "").map((line) => JSON.parse(line))
			data = data.concat(obj)
		}
	}
	return data
}

async function manualMapListens(listens: TrackData[]) {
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

			console.log(
				`Link listen ${listen.track_metadata.track_name} by ${listen.track_metadata.artist_name} (msid ${listen.recording_msid})`,
			)

			const lookup = await retry(
				async () =>
					await searchMB(
						encodeURIComponent(
							`${listen.track_metadata.track_name} ${listen.track_metadata.artist_name} ${
								listen.track_metadata.release_name || ""
							}`.toLowerCase(),
						),
						duration,
					),
				{
					multiplier: 2,
					maxTimeout: 60000,
					maxAttempts: 10,
					minTimeout: 100,
					jitter: 1,
					isRetriable: (err) => (err.status >= 500),
				},
			)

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

				if (input) {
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
			return listen;
		}


		return { ...listen, track_metadata: { ...listen.track_metadata, mbid_mapping: mbidMapping } }
	})
}

async function searchMB(
	query: string,
	duration?: number,
): Promise<MBData[]> {
	const params = new URLSearchParams({
		fmt: "json",
		dismax: "true",
	})
	const recordings = await fetch(
		"https://musicbrainz.org/ws/2/recording/?" + params + "&query=" + query,
		{
			headers: { "User-Agent": USER_AGENT },
		},
	)
		.then((res) => res.ok ? res.json() : Promise.reject({ status: res.status }))
		.then((json) => json.recordings)

	if (duration != null) {
		return recordings.filter((recording: MBData) => Math.abs(recording.length - duration) <= 3000) ?? recordings
	}

	return recordings
}

function buildArtistCredit(artistCredit: MBArtistCredit[]): string | undefined {
	return artistCredit?.reduce(
		(accum, curr) => accum + curr.name + (curr.joinphrase ?? ""),
		"",
	)
}

function normalizeTitle(s) {
	return s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()
}

function topArtists(listens: TrackData[]) {
	const counts = new Map<string, number>()
	for (const listen of listens) {
		if (listen.track_metadata.mbid_mapping != null) {
			for (const mbid of listen.track_metadata.mbid_mapping?.artist_mbids) {
				counts.set(mbid, (counts.get(mbid) ?? 0) + 1)
			}
		}
	}

	const sorted = Array.from(counts.entries())
		.map(([mbid, count]) => ({ mbid, count }))
		.sort((a, b) => (b.count - a.count))

	console.log(sorted.slice(0, 25))
}


function topTracks(listens: TrackData[]) {
	const counts = new Map<string, number>()
	for (const listen of listens) {
		if (listen.track_metadata.mbid_mapping != null) {
			counts.set(listen.track_metadata.mbid_mapping.recording_mbid, (counts.get(listen.track_metadata.mbid_mapping.recording_mbid) ?? 0) + 1)
		}
	}

	const sorted = Array.from(counts.entries())
		.map(([mbid, count]) => ({ mbid, count }))
		.sort((a, b) => (b.count - a.count))

	console.log(sorted.slice(0, 25))
}

const rawListens = await mergeFiles("./data")
const listenData = await manualMapListens(rawListens)

// const mappedData = JSON.parse(Deno.readTextFileSync("out.json")) as TrackData[]
topTracks(listenData)