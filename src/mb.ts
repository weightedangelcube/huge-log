import { USER_AGENT } from "./utils.ts"

export interface MBArtistCredit {
	name: string
	joinphrase: string
	artist: { id: string }
}

export interface MBRecording {
	id: string
	"artist-credit-id": string
	title: string
	length: number
	"artist-credit": MBArtistCredit[]
	"first-release-date": Date
	releases: { id: string; title: string }[]
}

export async function mbSearchRecording(query: string, dismax: boolean, duration?: number): Promise<MBRecording[]> {
	const params = new URLSearchParams({
		fmt: "json",
		dismax: `${dismax}`,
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
		return recordings.filter((recording: MBRecording) => Math.abs(recording.length - duration) <= 3000) ??
			recordings
	}

	return recordings
}

export async function mbSearchArtist(query: string, dismax: boolean): Promise<{ id: string; name: string }[]> {
	const params = new URLSearchParams({
		fmt: "json",
		dismax: `${dismax}`,
	})

	return await fetch(
		"https://musicbrainz.org/ws/2/artist/?" + params + "&query=" + query,
		{
			headers: { "User-Agent": USER_AGENT },
		},
	)
		.then((res) => res.ok ? res.json() : Promise.reject({ status: res.status }))
		.then((json) => json.artists)
}

export async function mbLookup(mbid: string, endpoint: string): Promise<{ id: string; title: string }> {
	const params = new URLSearchParams({
		fmt: "json",
	})

	return await fetch(
		`https://musicbrainz.org/ws/2/${endpoint}/` + mbid + "?" + params,
		{
			headers: { "User-Agent": USER_AGENT },
		},
	)
		.then((res) => res.ok ? res.json() : Promise.reject({ status: res.status }))
}

export function buildArtistCredit(artistCredit: MBArtistCredit[]): string {
	return artistCredit?.reduce(
		(accum, curr) => accum + curr.name + (curr.joinphrase ?? ""),
		"",
	)
}
