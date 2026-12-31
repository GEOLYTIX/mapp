mapp.ui.locations.entries.i_like = i_like

function i_like(entry) {

  return mapp.utils.html.node`<div>
    <div>Likes: ${entry.value ?? 0}</div>
    <button style="height: 100px;" onclick=${like}>
      <embed
        style="height: 100%; pointer-events: none;"
        src="https://geolytix.github.io/mapp/foss4g_workshop/thumb-up.svg" />
    </button>`

  function like() {

    entry.newValue = (entry.value || 0) + 1
    entry.location.update()
  }
}
