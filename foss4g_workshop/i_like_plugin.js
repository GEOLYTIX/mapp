mapp.ui.locations.entries.i_like = i_like

function i_like(entry) {

  const countNode = mapp.utils.html.node`<div>Likes: ${entry.value ?? 0}</div>`
  const button = mapp.utils.html.node`
    <button style="height: 100px;" onclick=${like}>
      <embed
        style="height: 100%; pointer-events: none;"
        src="https://geolytix.github.io/mapp/foss4g_workshop/thumb-up.svg" />
    </button>`

  return mapp.utils.html.node`<div>${countNode}${button}</div>`

  async function like() {

    // Update the location field if no increment query is configured.
    if (!entry.increment_query) {
      entry.newValue = (entry.value || 0) + 1
      entry.location.update()
      return
    }

    button.disabled = true

    const params = mapp.utils.queryParams({
      location: entry.location,
      query: entry.increment_query,
      queryparams: { id: true, table: true, qID: true }
    })

    const response = await mapp.utils.xhr(
      `${entry.location.layer.mapview.host}/api/query?${mapp.utils.paramString(params)}`
    )

    button.disabled = false

    // The response may be a value, a row, or an array of rows.
    const [row] = [response].flat()
    const likes = Number.parseInt(row?.[entry.field] ?? row, 10)

    if (Number.isNaN(likes)) {
      console.error('Failed to increment likes:', response)
      return
    }

    entry.value = likes
    countNode.textContent = `Likes: ${likes}`
  }
}
