# One free place under concurrent load

Run `npm run test:load` with Node 24. The script launches four independent Node processes on loopback, all using the same temporary SQLite file. It fills 11 of KB1's 12 places, then dispatches requests with distinct phones and an identical timestamp in a single Promise.all. Each run starts with a new database.

| Simultaneous joins | New members | Waiting | Occupied | Next offer |
| ---: | ---: | ---: | ---: | --- |
| 20 | 1 | 19 | 12/12 | Position 1 |
| 30 | 1 | 29 | 12/12 | Position 1 |

Both runs passed on Node 24.22.0. The script checks every returned waiting number against the stored queue. It then removes one member and checks that the earliest waiter receives the offer and that members plus held places still equal capacity.

SQLite grants one writer the lock before the availability check. A request commits the new row, any promotions, the clock and the audit events together. The next writer sees this committed result. Simultaneous arrivals are ordered by the entry ID assigned under the lock. An additional database trigger rejects inserts or promotions above capacity.

This checks correctness on a single host with shared storage. It does not measure throughput or simulate separate database replicas.
