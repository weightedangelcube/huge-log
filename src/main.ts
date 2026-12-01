import { parseArgs } from "@std/cli/parse-args"
import { manualMapListens, parseListenFiles, TrackData } from "./lb.ts"
import { topArtists, topTracks } from "./stats.ts"
import { parseTimeframe } from "./utils.ts"
import { buildArtistCredit } from "./mb.ts"

let listenData: TrackData[]

async function main(): Promise<void> {
	const args = parseArgs(Deno.args)

	if (args.help ?? args["?"]) {
		if (args.help === "top" || args["?"] === "top") {
			console.log("Usage: huge-log -p [PATH] [artists | tracks] [month | year | all]")
			Deno.exit(0)
		}

		console.log("Usage: huge-log [COMMAND]")
		console.log("\nCommands:")
		console.log("  link                      Display your unlinked MSIDs and link them with the help of")
		console.log("                            MusicBrainz lookup")
		console.log("  top                       Display your top artists or tracks. Optionally specify a time period.")
		console.log("\nRequired flags:")
		console.log("  -p, --path                Path to a ListenBrainz dump (i.e. a folder containing .jsonl files),")
		console.log("                            or a .json file containing listen data")
		console.log("Optional flags:")
		console.log("  -h, --help                Display this help and exit")
		Deno.exit(0)
	}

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
					console.dir(
						await topArtists(listenData, parseTimeframe(args._[2]), "America/Toronto").then((data) =>
							data.reduce((acc, { artist, count }) => `${acc}\n${artist.name} − ${count} plays`, "")
						),
					)
					break
				case "tracks":
					console.dir(
						await topTracks(listenData, parseTimeframe(args._[2]), "America/Toronto").then((data) =>
							data.reduce(
								(acc, { recording, count }) =>
									`${acc}\n${recording.title} by ${
										buildArtistCredit(recording["artist-credit"])
									} − ${count} plays`,
								"",
							)
						),
					)

					break
				default:
					console.error("You must specify one of: artists | tracks")
			}
	}
}

main()
