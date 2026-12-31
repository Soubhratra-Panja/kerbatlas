# KerbAtlas

[Find a route](https://soubhratra-panja.github.io/kerbatlas/#routes) · [Open the planner](https://soubhratra-panja.github.io/kerbatlas/) · [See automated checks](https://github.com/Soubhratra-Panja/kerbatlas/actions/workflows/check.yml)

Which tiny gap in a walking network keeps a whole neighborhood from reaching a clinic? A ramp at one end of a path might help nobody until a crossing at the other end is fixed too. KerbAtlas finds combinations that work together within a budget.

![Alderbank step-free access plan](preview.jpg)

## Try it in two minutes

1. Compare **Before** and **After** on the map. The sample district, costs, times and population counts are fictional.
2. Set a destination, time limit and budget. Green routes show one shortest connection per residential area that meets your limit. Tap a home for its route. Select a path to change the repair list or simulate a closure.
3. Explore the budget curve. Each point is the first budget that reaches a new high. Look at which places are still outside the limit and which path closures would undo the most progress.
4. Use **Edit map** to enter your own locations and footpaths. Travel times come from your observations. Map distances are schematic. A zero-cost path is already open. A positive cost represents a repair that would make it step-free.
5. Save a district file before clearing browser data. Export the impact table or print the plan to discuss with residents.

## Find the nearest service

Open **Routes**. Pick a starting point and a service category or exact destination. Tap **B · Finish** to set an endpoint on the map. The blue path minimizes modeled travel minutes. The nearest-service search skips the starting location itself. A named trip to the same place takes zero minutes.

In the original Alderbank sample, start at **West End** with a 12-unit budget. Before repairs the nearest service is Cedar Clinic, eight minutes away. After repairs Old Market takes five minutes. Another way to Old Market takes eleven minutes. Select a leg to inspect it, compare the effect of a closure or save the itinerary as text.

The budget slider initially focuses on the range where access can improve. **Full range** includes the cost of every candidate repair. The next-gain hint explains when an extra unit leaves the best plan unchanged. Changing the budget switches to the optimized plan. One **Undo** restores a previous manual plan or reverses one drag.

### How route search works

- Each usable path contributes two directed edges. A closed path stays unavailable. The time limit flags long journeys while keeping them visible. The repair planner continues to maximize district-wide access.
- The default search adapts the recursive bounded multi-source shortest-path method (BMSSP) from [Duan, Mao, Mao, Shu and Yin, STOC 2025](https://arxiv.org/abs/2504.17033). It explores short waves, selects pivots, processes bounded batches recursively and merges the results of local searches. For at most 48 places it uses sorted arrays and maps for small queues. This implementation makes no claim to the paper’s asymptotic bound or a speed advantage.
- An independent Dijkstra search checks every distance, hop count and predecessor edge. A failed comparison shows a warning and uses Dijkstra. Ties favor fewer legs, then stable location indices. **Play search** and the step slider show provisional times for the main search. Edge counts include repeated examinations and exclude extra detour calculations.
- To find an alternative, exclude each leg of the fastest route in turn and keep the shortest remaining journey to the same place. Each distinct simple route must omit at least one of those legs. Delay estimates hold repairs fixed. Closing a path in the planner can also change which repairs are funded.
- When a trip is disconnected, an additional search minimizes extra repair cost, then travel time. It values each cost unit above the longest possible simple journey. The proposal never opens a closed path or spends the budget automatically.

## Worked example

Alderbank has 3,220 modeled residents and 24 candidate repairs. Under a seven-minute limit, 854 people have a route to at least one service. A budget of 12 units gives a modeled optimum of 2,573 people. One unit in the example is ₹10,000. Costs are illustrations only.

Twenty-four independent yes/no repair choices give 16,777,216 subsets including the empty set and over-budget sets. Checking each for one minute would take about 31.9 years without breaks. This comparison describes the search space, not development time or a measured human workload.

## Implementation

- A multi-source search processes paths in increasing travel time. At each junction, a path is unnecessary if an earlier path requires a subset of its repairs.
- Each feasible path contributes its residential area to a bitset indexed by required repairs. A subset OR transform computes which areas are served for every possible plan. Multiple destinations never double-count a resident.
- The transform uses pages of up to 131,072 entries. Precomputed half sums provide population and cost totals. The solver keeps the highest headcount at each cost, then discards plans that fail to improve on cheaper ones. Ties favor lower cost, then lower binary mask in road order.
- A separate shortest-path calculation reconstructs routes and tests the effect of closing each used path with the selected repairs held fixed.
- Limits are 48 locations, 26 residential areas, 100 paths, 24 candidate projects and 30 whole minutes. Very dense path searches stop with an explicit warning. No approximate result is presented as optimal.

## Run and test

Serve the repository over HTTP with Node.js 22 or newer. The runtime uses browser APIs and no external map service or API key.

```sh
node server.cjs
node --test test.cjs
```

Open [the local workspace](http://127.0.0.1:4387/). The optimizer tests check every budget across 60 seeded networks. The route tests compare both searches against Floyd–Warshall from 5,880 starting points on 240 more graphs. Browser checks cover mouse dragging, keyboard changes, undo, search playback, downloads and six viewport widths.

## Responsible use

This is a planning model. It assumes bidirectional paths, additive times and costs, and full passability after each selected repair. It optimizes total headcount. A small community may be left behind. Review the area table, use local surveys and involve residents before making decisions. The results cannot certify accessibility, estimate construction costs, or provide navigation. Use aggregate counts and keep identifying household data out of shared files.
