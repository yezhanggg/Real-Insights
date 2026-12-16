---
title: Street micro-simulation (3D viewer)
approved: false
summary: Draft. The moving vehicles, buses, bikes and people in the 3D city model. A lane graph from OSM and City data; car following by the intelligent driver model with simplified MOBIL lane changes; fixed-time signals with an assumed cycle (no City timing is published); each street receives its hour's volume (vehicles join or park to match it); SEPTA buses placed by the GTFS timetable. Runs in the browser at a fixed 0.1 s step. Indicative only. Not yet approved.
---

# Street micro-simulation (3D viewer)

**Status: draft, not yet approved.** Written 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, C2). The viewer labels everything it draws from this method
"modelled · not yet approved", and the signals "assumed timing".

Code: `pixel-axon/web/src/mobility/sim.worker.ts` (the simulation), `data.ts` (reading the pack),
`MobilityLayer.tsx` and `agents.ts` (drawing), `api.ts` (street edits and numbers for the edit tool). The network and
volumes come from `pixel-axon/model3d/mobility/` (`graph.py`, `demand.py`, `pack.py`).

## Purpose

Show traffic moving on the real street network at about the volumes of the chosen hour, so the street scene reads
true for its time of day, and give the edit tool a rough local view of what a street closure does. It is not a
traffic study: it does not predict delays or travel times for decisions.

## Inputs

- **Lane graph** (`graph.py`): OSM drivable ways with lanes, one-way, turn lanes, turn restrictions and speeds;
  lane centrelines offset inside the City curb polygon; turn connectors through each junction; junction control
  from the City's Intersection_Controls (else OSM); the network reaches 300 m beyond the box.
- **Hourly volume per link and direction** (`traffic-volume-model`): a DVRPC count where one is snapped to the
  street (with its year), else the trained model's median.
- **Turn ratios** (`demand.py`): no turning-movement counts are available from DVRPC's API, so the share of a link's
  vehicles taking each next link is proportional to that link's daily volume (modelled).
- **SEPTA GTFS** (static feed): bus trips with the stop times in the extent, per weekday, Saturday and Sunday.

## Steps

1. **Area.** Vehicles and bikes are simulated on the whole network (the box and 300 m around it), so queues reach
   in from outside and the counted streets in the margin carry traffic; they are drawn only inside the box.
2. **Step.** A fixed 0.1 s step in a web worker. The viewer's clock (the sun tool's date and time) is the
   simulation's clock; playing runs it at 1, 2, 4 or 8 times real time.
3. **Car following:** the intelligent driver model (Treiber, Hennecke and Helbing 2000). Cars: maximum acceleration
   1.8 m/s², comfortable braking 2.2 m/s², minimum gap 1.6 m, time headway 1.0 s (urban values; the first draft's
   1.25 s headway gave too little capacity at the signals); desired speed 85–110% of the
   street's speed. Vans and trucks are longer. The leader is the next vehicle on the lane, or on the next one or
   two segments of the chosen path, or a vehicle on another connector merging into the same lane further along.
4. **Lane changes:** a simplified MOBIL (Kesting, Treiber and Helbing 2007), within one street piece only:
   politeness 0.3, threshold 0.25 m/s², the new follower may not need to brake harder than 3.5 m/s², a slight
   keep-right bias, and the new lane must still lead to the street already chosen.
5. **Junctions.** At each lane's end a vehicle takes a turn connector in proportion to the turn ratios (U-turns
   rarely). **Signals are fixed-time with an assumed timing**: a 90 s cycle, two phase groups (approaches split by
   axis), green 40 s, amber 3 s, all-red 2 s, offsets from a hash of the junction. Vehicles stop on red, and on
   amber when they can stop at 3.5 m/s². Stop and all-way stop: stop, wait 1 s, go. Paths crossing inside a
   junction are not checked against each other (the signals keep the groups apart; at stop signs they can overlap).
6. **How many vehicles.** Each street should receive its hour's volume q. Every second the simulation compares
   q with the rate of vehicles arriving from upstream (a five-minute moving rate): where fewer arrive, vehicles
   join at the street's start at the shortfall's rate (from the network's edge, a side street, a garage or the
   kerb; faded in); where more than 1.1 q arrive, the share above q parks part-way along (slows, fades out). Turns
   follow the ratios. On a jump of the clock each street is first filled with q × (L / v + w) / 3600 vehicles
   (L its length, v 85% of its speed, w the mean wait at its end: 14 s at a signal, 5 s at a stop) and the
   upstream rate starts at 70% of q. The total is capped (below).
7. **Buses** are not in the car following: each is placed along its route pattern by the timetable, moving between
   stops with about 12 s at each stop.
8. **Caps.** At most 1,500 vehicles, 400 bikes, 4,000 people and 160 buses at once. When the hour needs more, every
   street's volume is scaled by the same share (checked every 10 s: a fleet at 96% of its cap draws 7% fewer) and
   the viewer says "showing 1 in N"; flows reported by `metrics()` are scaled back up.
9. **Flow mode.** While the sun tool plays its day (minutes pass in seconds), on a computer too slow for the live
   step (worker step over 8 ms for 3 s), or when chosen: no state. Each lane carries fixed candidate places moving
   at 75% of the street's speed; a candidate shows when its hash is under the hour's density
   (q × (L / v + w) / L agents per metre). Any change of hour is instant; there are no queues.
10. **Street edits** (`api.ts` `applyNetworkPatch`): a closed street piece takes no vehicles or bikes and drivers
    choose among the open streets at each junction (local diversion, no trip routing); fewer lanes close the outer
    lanes; adding lanes is not modelled; a new bike lane moves bikes to it but does not change how many there are.

## Outputs

- The moving agents (x, z, heading, kind, walk or pedal phase), ten snapshots a second, blended on the GPU.
- `metrics()`: per link, vehicles per hour over the last 15 simulated minutes (scaled back up by the cap), vehicles
  queued now, and mean journey times between network edges.

## Validation

**GEH, 2026-12-15, pack v1.1** (`geh_targets.json`: 177 vehicle links with a DVRPC count, hours 08 and 17). The
worker ran in Node from a clock jump to hh:00, and the simulated flow (vehicles leaving each link, 14 completed
minutes, hh:22–hh:37, scaled up by "1 in N") was compared with the counted hour:

| Hour | GEH < 5 (all 177) | GEH < 5 (83 in the box) | GEH < 10 | simulated / counted, median | 1 in N |
|---|---|---|---|---|---|
| 08:00 | 96.6% | 98.8% | 97.7% | 0.93 | 1.15 |
| 17:00 | 92.1% | 96.4% | 98.9% | 0.95 | 1.24 |

Both hours pass the plan's target (GEH < 5 on at least 85%). **Read this as a calibration check, not as
validation.** The counted links' counts are themselves the simulation's targets (step 6 adds or parks vehicles
until each street receives its volume), so the check shows that the moving traffic reproduces its inputs (the
turn ratios, signals and lane capacity let it), not that the volume model is right. The volume model's own held-out
error is in `traffic-volume-model.md`. The misses are all under-counts on busy approaches (queues at assumed signals,
a few links over 600 vehicles an hour per lane). One run per hour; the simulation is stochastic.

Development history, same test: with the first controller (vehicles per street from q × travel time) 36% and 33%;
balancing arrivals instead, but against all arrivals (which settles half way) and with the box + 160 m only, 39% and
37%; balancing against upstream arrivals, 75% and 54%; with the cap adapting (the fleet had been pinned at its cap at
17:00), the table above.

**Speed:** worker step 0.3–1.4 ms (EMA) for 1,500 vehicles, about 170–400 bikes and 3,400 people (Apple M-series).
No agent with a non-finite place. 17:00 shows 1,500 vehicles, 3,422 people, 171 bikes, 29 buses; 03:00 shows
153, 119, 10 and 0.

## Limits

- **Signal timing is assumed**: queues, delays and journey times are indicative only.
- No trip routing: vehicles choose turns locally, so a closure diverts traffic only to the nearest open streets.
- Parking, loading, double parking, buses pulling in, incidents, weather and events are not simulated.
- Junction conflicts are only separated by the signals; at stop signs two paths can overlap for a moment.
- Buses do not interact with the cars (they can overlap); they follow the schedule, not the live feed.
- The road photo in the real look still shows the cars that were there when it was flown.
