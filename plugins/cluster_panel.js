/**
# Cluster Panel

Setting the layer `cluster.panel` flag will enable the cluster panel to be added to the layer view.

The cluster.panel flag will be set if the plugin is configured as `layer.cluster_panel{}`.
 
### Distance or resolution
A WKT/Geojson cluster layer can be configured with a pixel `distance` as integer.

Clustering in the browser through the Openlayers cluster source requires the whole dataset to be loaded and is therefore limited to point datasets which can be loaded as a whole.

A resolution can be defined to enable clustering in the database.

Clustering in the database allows to query huge datasets.

A resolution cluster is only available to cartographic projected point datasets (eg. 3857).

```js
"cluster": {
  "panel": true,
  "resolution": 0.1, // or distance in pixel [integer]
  "resolution_desc": "Resolution",
  "hexgrid": true, // only for resolution cluster
}
```

The `cluster_panel` plugin method could be called from a locale if misconfigured and shouldn't do anything but warn.

@module cluster_panel
@author @dbauszus-glx 
*/

mapp.utils.versionCheck('4.13')
  ? console.log(`cluster_panel v4.13.0`)
  : console.warn(
      `Mapp version below v4.13.0. Please use the v4.8.0 cluster_panel plugin instead.`,
    );

mapp.utils.merge(mapp.dictionaries, {
  en: {
    cluster_panel: 'Icon Clustering',
    cluster_panel_distance: 'Distance in pixel between cluster locations.',
    cluster_panel_resolution: 'Resolution',
    cluster_panel_hexgrid: 'Use Hex Grid',
  },
});

mapp.plugins.cluster_panel = () => {
  console.warn(
    `The panel flag must be set in the layer.cluster config to add a cluster panel to the layer.view drawer.`,
  );
};

mapp.ui.layers.panels.cluster = clusterPanel;

/**
@function clusterPanel

@description
The panel flag must be set in the layer cluster configuration.

The panel method returns a drawer with interface elements to control the cluster distance or resolution.

@param {Object} layer Mapp layer object
@param {Object} layer.cluster The layer default style.
@param {integer} [layer.cluster.distance] Distance for clustering in the browser [Openlayers].
@param {string} [layer.cluster.panel.distance_desc] Label for cluster distance slider.
@param {numeric} [layer.cluster.resolution] Resolution for clustering in the database.
@param {string} [layer.cluster.panel.resolution_desc] Label for cluster resolution slider.
@param {boolean} [layer.cluster.hexgrid] Enable hexgrid for resolution cluster.
@param {string} [layer.cluster.panel.hexgrid_desc] Label for hexgrid checkbox.
@returns {HTMLElement} A drawer element with controls for cluster parameter.
*/
function clusterPanel(layer) {
  if (!layer.cluster.panel) return;

  // Initialize a timeout variable for delayed actions
  let timeout;

  // Create an array to store UI elements
  const elements = [];

  // Check if icon_scale is provided (outdated)
  if (layer.cluster.panel.icon_scale) {
    console.warn(
      `Layer ${layer.key} The layer.cluster_panel.icon_scale parameter is outdated. Please change this to layer.icon_scaling.clusterScale and use the icon_scaling plugin.`,
    );
  }

  // Check if layer clustering settings have distance defined and cluster_panel distance is enabled
  if (typeof layer.cluster.distance === 'number') {
    const min = layer.cluster.minDistance ?? 0;
    const max = layer.cluster.maxDistance ?? 100;

    // Push a slider element for adjusting cluster distance
    elements.push(
      mapp.ui.elements.slider({
        data_id: `${layer.key}-cluster-distance`,
        label:
          layer.cluster.panel.distance_desc ||
          mapp.dictionary.cluster_panel_distance,
        min,
        max,
        // Val is Deprecated in v4.10.0 so including value too
        val: parseInt(layer.cluster.distance, 10),
        value: parseInt(layer.cluster.distance, 10),
        callback: (e) => {
          // e.target.value deprecated in v4.10.0, so including e too
          const raw = e?.target?.value ?? e;
          const rawStr = String(raw ?? '').trim();
          if (!/^-?\d+$/.test(rawStr)) return;
          const parsed = Number.parseInt(rawStr, 10);
          if (!Number.isFinite(parsed) || parsed < min || parsed > max) return;

          layer.cluster.distance = parsed;
          clearTimeout(timeout);
          timeout = setTimeout(() => layer.reload(), 400);
        },
      }),
    );
  }

  // Check if layer clustering settings have resolution defined and cluster_panel resolution is enabled
  if (
    typeof layer.cluster.resolution === 'number' &&
    layer.cluster.resolution > 0
  ) {
    // Push a slider element for adjusting cluster resolution
    elements.push(
      mapp.ui.elements.slider({
        label:
          layer.cluster.panel.resolution_desc ||
          mapp.dictionary.cluster_panel_resolution,
        data_id: `${layer.key}-cluster-resolution`,
        min: 1,
        max: 100,
        // Val is Deprecated in v4.10.0 so including value too
        val: parseInt(1 / layer.cluster.resolution, 10),
        value: parseInt(1 / layer.cluster.resolution, 10),
        callback: (e) => {
          // e.target.value deprecated in v4.10.0, so including e too
          const raw = e?.target?.value ?? e;
          const rawStr = String(raw ?? '').trim();
          if (!/^\d+(\.\d+)?$/.test(rawStr)) return;
          const num = Number(rawStr);
          if (!Number.isFinite(num) || num < 1 || num > 100) return;

          layer.params.resolution = 1 / num;
          clearTimeout(timeout);
          timeout = setTimeout(() => layer.reload(), 400);
        },
      }),
    );
  }

  // Check if layer clustering settings have hexgrid defined (both true and false)
  if (typeof layer.cluster.hexgrid === 'boolean') {
    // Push a checkbox element for enabling hex grid
    elements.push(
      mapp.ui.elements.chkbox({
        label:
          layer.cluster.panel.hexgrid_desc ||
          mapp.dictionary.cluster_panel_hexgrid,
        data_id: `${layer.key}-cluster-hexgrid`,
        checked: layer.cluster.hexgrid,
        onchange: (checked) => {
          layer.cluster.hexgrid = checked;
          layer.params.template = layer.cluster.hexgrid
            ? 'cluster_hex'
            : 'cluster';
          clearTimeout(timeout);
          timeout = setTimeout(() => layer.reload(), 400);
        },
      }),
    );
  }

  if (!elements.length) return;

  // Create a drawer element to contain the UI elements
  const drawer = mapp.ui.elements.drawer({
    data_id: `${layer.key}-cluster-panel`,
    class: 'raised',
    header: mapp.utils.html`
        <h3>${mapp.dictionary.cluster_panel}</h3>
        <div class="material-symbols-outlined caret"/>`,
    content: mapp.utils.html`${elements}`,
  });

  // Return the created drawer element
  return drawer;
}
