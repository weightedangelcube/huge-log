import { parseArgs } from "@std/cli/parse-args"
import { manualMapListens, parseListenFiles, TrackData } from "./lb.ts"
import { topArtists, topTracks } from "./stats.ts"
import { Timeframe } from "./utils.ts"

let listenData: TrackData[]

async function main(): Promise<void> {
	const args = parseArgs(Deno.args)
	const path = args.path ?? args.p

	try {
		if (typeof path !== "string") {
			throw new Error("You must specify a path!")
		}

		const pathInfo = Deno.statSync(path)

		if (pathInfo.isDirectory) {
			listenData = parseListenFiles(path)
		} else if (pathInfo.isFile) {
			listenData = JSON.parse(Deno.readTextFileSync(path)) as TrackData[]
		} else {
			throw new Error("Specified path isn't file or directory?!")
		}
	} catch (e) {
		console.error("Couldn't parse listens:", e)
		Deno.exit(1)
	}

	switch (args._[0]) {
		case "link":
			listenData = await manualMapListens(listenData)

			Deno.writeTextFileSync("listens.json", JSON.stringify(listenData, null, 4))
			console.info("Wrote listen data to ./listens.json.")
			break
		case "top":
			switch (args._[1]) {
				case "artists":
					console.dir(await topArtists(listenData, Timeframe.ThisMonth, "America/Toronto").then((data => data.reduce((acc, {artist, count}) => `${acc}\n${artist.name} − ${count} plays`, ""))))
					break
				case "tracks":
					console.dir(await topTracks(listenData, Timeframe.ThisMonth, "America/Toronto"))
					break
				default:
					console.error("You must specify one of: artists | tracks")
			}
	}
}

main()