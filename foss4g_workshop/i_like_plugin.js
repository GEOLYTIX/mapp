mapp.ui.locations.entries.i_like = i_like

function i_like(entry) {

  const countNode = mapp.utils.html.node`<div>Likes: ${entry.value ?? 0}</div>`
  const button = mapp.utils.html.node`
    <button style="height: 100px;" onclick=${increment_likes}>
      <embed
        style="height: 100%; pointer-events: none;"
        src="https://geolytix.github.io/mapp/foss4g_workshop/thumb-up.svg" />
    </button>`

  return mapp.utils.html.node`<div>${countNode}${button}</div>`

  async function increment_likes() {
    if (button.disabled) return
    button.disabled = true

    try {
      const queryParams = mapp.utils.queryParams({
        ...entry,
        query: entry.query || 'increment_likes',
        queryparams: {
          id: true,
          table: true,
          qID: true,
          ...entry.queryparams,
        },
      })

      const host = entry.host || entry.location?.layer?.mapview?.host || mapp.host || ''
      const response = await mapp.utils.xhr(
        `${host}/api/query?${mapp.utils.paramString(queryParams)}`
      )

      if (response instanceof Error) {
        console.error('Failed to increment likes:', response)
        return
      }

      const updatedCount = typeof response === 'number'
        ? response
        : Number(response?.[entry.field || 'likes'] ?? response?.likes)

      if (Number.isFinite(updatedCount)) {
        entry.value = updatedCount
        countNode.textContent = `Likes: ${entry.value}`
      }
    } finally {
      button.disabled = false
    }
  }
}
