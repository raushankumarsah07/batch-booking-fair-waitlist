export async function request(url, payload) {
  const response = await fetch(
    url,
    payload
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }
      : {}
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || response.statusText)
  return data
}
