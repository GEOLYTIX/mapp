# We 💖 plugins

Mapp is built around the idea that all kinds of functionality can be extended through [plugins](https://github.com/GEOLYTIX/xyz/wiki/Plugins).

We can a sample plugin from the mapp repository to the locale.

```json
"plugins": [
  "https://geolytix.github.io/mapp/plugins/coordinates.js"
],
"coordinates": {}
```

A button will be added to default view allowing the user to query the coordinates from a click into the mapview.

![image](https://github.com/user-attachments/assets/b6ffc35f-bd6c-4c93-b837-a55df46eb0ed)

A custom templates can also be added to the public folder to be deployed with the instance.

Add this script as `i_like_plugin.js` in the public folder. The plugin will create a custom entry type to increase a likes counter.

```js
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
      queryparams: { id: true }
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
```

Add the plugin location to the plugins array property in the JSON locale.

```json
"plugins": [
  "https://geolytix.github.io/mapp/plugins/coordinates.js",
  "/public/i_like_plugin.js"
],
```

A fields must be added to the locations table to store the likes count.

```SQL
ALTER TABLE locations ADD COLUMN likes integer default 0;
```

We can now add the entry for the plugin and its atomic increment query template to the locations infoj entries.

```json
{
  "type": "i_like",
  "field": "likes",
  "increment_query": "increment_likes"
}
```

The query template must be added to the templates of the workspace. The database will increment the count, so likes from different users at the same time are not lost.

The table and the ID field are fixed in the template and can not be set by the request. The `layer` flag and the `${filter}` param restrict the update to locations which the user can access through the layer.

```json
"increment_likes": {
  "layer": true,
  "template": "UPDATE locations SET likes = COALESCE(likes, 0) + 1 WHERE id = %{id} ${filter} RETURNING likes;",
  "value_only": true
}
```

The plugin will update the likes field of the location if the entry has no `increment_query`. The entry must have the `"edit": true` flag for the host to accept this update. Likes from different users at the same time may be lost, so the query template should be used for new layers.

The like button should now be available in the locations view.

[Screencast from 2024-11-29 17-53-50.webm](https://github.com/user-attachments/assets/1fdb07b4-abf7-48cc-9129-fb97d9f159a1)

👍👍👍
