import original from '../batches.json' with { type: 'json' }
import extra from '../extra-batches.json' with { type: 'json' }

// Keep the assignment file and its scheduling order intact for month replays.
export const catalogue = [
  ...original.map((b) => ({ ...b, sport: b.name.includes('Football') ? 'Football' : 'Cricket' })),
  ...extra,
]
export const sportById = new Map(catalogue.map((b) => [b.id, b.sport]))
