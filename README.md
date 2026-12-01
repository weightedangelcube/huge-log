# huge log

This project is intended to solve two problems in the wake of ListenBrainz recently being overwhelmed by an influx of
users:

1. **Lack of stats**

ListenBrainz stats are not being generated due to the servers crashing under high amounts of listens to be calculated.
We can resolve this issue by downloang an archive of a user's listens and running calculations on them manually.

2. **Unlinked listens**

Tracks submitted to MusicBrainz within the last two months have not received an entry in the ListenBrainz metadata
cache, again due to the servers being under high load. When downloading a listen dump, listens mapped to these tracks
will therefore have no `mbid_mapping` even if they have been linked. We can resolve this issue by manually searching
MusicBrainz for a corresponding MBID and editing the listen locally to include the correct mapping.

## Why the name?

[Huge log, no wipe.](https://youtu.be/QuMR7UyDsm0?t=1721)
