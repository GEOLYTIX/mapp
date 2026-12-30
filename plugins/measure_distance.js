/**
# measure_distance 📏
This plugin facilitates access to various measurement APIs from different providers within a unified system.

When loaded, the plugin enhances the default map view UI by adding a button. This button allows users to plot a start and endpoint on the map, enabling distance calculations.

As part of its functionality, the plugin introduces the `mapp.utils.routing.linestring()` method to the utility library.

The rubberband measurement feature is only enabled when a tooltip is provided.

Users have the flexibility to define either a single `route` or multiple `routes` within an array. Additionally, for seamless integration, tooltip keys for value conversion must be specified within the route configuration object.

### Sample Configuration
```json
"measure_distance": {
  "tooltip": {
    "convertTo": "km",
    "decimals": 1,
    "prefix": "GLX ",
    "suffix": " km"
  },
  "routes": [
    {
      "provider": "linestring", //default
      "convertTo": "km",
      "style": {
        "color": "#333",
        "opacity": 0.5,
        "width": 2
      }
    },{
      "provider": "here",
      "apiKey": "***",
      "style": {
        "color": "red"
      }
    },{
      "provider": "mapbox",
      "access_token": "***",
      "style": {
        "color": "blue"
      }
    }
  ]
}
```

@module measure_distance
@author @dbauszus-glx
*/

mapp.utils.versionCheck?.('4.13')
  ? console.log('measure_distance v4.13')
  : console.warn('measure_distance v4.13 exceeds mapp version.');

// css for overlay styling
document.head.prepend(mapp.utils.html.node`<style>
  .tooltip-overlay {
    background-color: var(--color-base-tertiary);
    padding: 5px;

    .route-line {
       border: 1px solid var(--color-base-secondary);
       border-radius: 1px;
    }

    span {
      white-space: nowrap;
    }

    &.grid {
      display: grid;
      grid-template: auto / 5px 1fr;
      grid-gap: 2px;
  }
}
</style>`);

// Add dictionary definitions
mapp.utils.merge(mapp.dictionaries, {
  en: {
    measure_distance: 'Measure Distance',
    measure_distance_start: 'Click on the map to start drawing a route.',
    measure_distance_end:
      'Double click, press ESC or click the Measure Distance button to finish.',
  },
  pl: {
    measure_distance: 'Mierz Odległość',
    measure_distance_start: 'Kliknij by rozpocząć',
    measure_distance_end:
      'Podwójne kliknięcie, naciśnij ESC lub kliknij przycisk Mierz Odległość, aby zakończyć',
  },
});

/**
Measure distance function that will trigger on load.
@function measure_distance
@param {Object} plugin
@param {Object} mapview
*/
mapp.plugins.measure_distance = (plugin, mapview) => {
  // Find the btnColumn element.
  const btnColumn = document.getElementById('mapButton');

  // Append the plugin btn to the btnColumn.
  btnColumn?.append(mapp.utils.html.node`
    <button
      data-id="plugin-measure-distance"
      title=${mapp.dictionary.measure_distance} class="btn-measure-distance"
      onclick=${onclick}>
      <span class="material-symbols-outlined notranslate">straighten`);

  let highlightTimeout;

  // The content of the popup created by this plugin.
  let popupContent;

  /**
   * @function onclick
   * @param {event} e
   */
  function onclick(e) {
    // Must be assign from e.target only if undefined.
    // Otherwise the escape [key] cancellation will assign key as target.
    plugin.btn ??= e.currentTarget || e.target;

    clearTimeout(highlightTimeout);

    // Cancel draw interaction if active.
    if (plugin.btn.classList.contains('active'))
      return mapview.interactions.highlight();

    // Routing methods are conditions for the mapview drawing interaction.
    plugin.conditions = plugin.routes
      ?.map((route) => {
        // 'linestring' is the default routing
        route.provider ??= 'linestring';

        if (!Object.hasOwn(mapp.utils.routing, route.provider)) {
          console.warn(`No routing util for provider: ${route.provider}`);
          return;
        }

        // The default units for all routes is meter.
        route.units ??= 'meter';

        route.popup ??= plugin.popup;
        route.clearPopup = clearPopup;

        // Return routing method.
        return mapp.utils.routing[route.provider](route, mapview);
      })
      .filter((condition) => typeof condition === 'function');

    // Initiate drawing on mapview with config as interaction argument.
    mapview.interactions.draw(plugin);

    // Style plugin button as active.
    plugin.btn.classList.add('active');

    // Create the helpDialog.
    // Define help dialog for highlight interaction.
    plugin.helpDialog = {
      data_id: 'dialog_measure_distance',
      header: mapp.utils.html`<h3>${mapp.dictionary.measure_distance}</h3>`,
      content: mapp.utils.html.node`<ul>
      <li>${mapp.dictionary.measure_distance_start}</li>
      <li>${mapp.dictionary.measure_distance_end}</li>
      </ul>`,
    };

    mapp.ui.elements.helpDialog(plugin.helpDialog);
  }

  // Assign route as routes array.
  if (plugin.route) {
    plugin.routes = [plugin.route];
  }

  Object.assign(plugin, {
    type: 'LineString',
    drawend: null, // prevent draw interaction contextmenu.
    finishCondition: null,
    callback,
    popup,
  });

  plugin.tooltip &&= {
    onChange,
    ...plugin.tooltip,
  };

  // Assign style for draw interaction geometry.
  plugin.style &&= new ol.style.Style({
    stroke: new ol.style.Stroke(plugin.style),
  });

  // Incremented to invalidate a pending conversion.
  let changeId = 0;

  function callback() {
    changeId++;

    // Remove the help dialog.
    mapp.ui.elements.helpDialog();

    // Remove routeLayer from map and abort pending routing requests.
    plugin.routes?.forEach((route) => {
      route.abort ? route.abort() : route.xhr?.abort();
      if (route.L) {
        mapview.Map.removeLayer(route.L);
        delete route.L;
      }
    });

    // Remove active class from button.
    plugin.btn?.classList.remove('active');

    // Set highlight interaction after 400ms only if no other interaction has started.
    const finishedInteraction = mapview.interaction;
    clearTimeout(highlightTimeout);
    highlightTimeout = setTimeout(() => {
      if (
        !mapview.interaction ||
        mapview.interaction === finishedInteraction
      ) {
        mapview.interactions.highlight();
      }
    }, 400);
  }

  /**
   * Function that will create a mapview popup
   * @function popup
   */
  function popup() {
    // Create mapview popup with routes results.
    // get interaction style object in order to show colour for generic route
    const interactionStyle = mapview.interaction?.Layer?.getStyle?.();
    // get style definition from style
    const interactionStyleObject =
      typeof interactionStyle === 'function'
        ? interactionStyle()
        : interactionStyle;
    // Handle both single Style and Style[] definitions.
    const primaryStyle = Array.isArray(interactionStyleObject)
      ? interactionStyleObject[0]
      : interactionStyleObject;
    const stroke = primaryStyle?.getStroke?.()?.getColor?.() || '#333';

    // Create the popup content with tooltip and routes.
    popupContent = mapp.utils.html.node`
          <div class="tooltip-overlay grid">
            ${
              (plugin.tooltip &&
                mapp.utils
                  .html`<div class="route-line" style=${'background-color: ' + stroke}></div>
                  <span>${plugin.val}</span>`) ||
              ''
            }
            ${plugin.routes
              ?.filter((route) => route.val)
              .map(
                (route) => mapp.utils.html`
              <div class="route-line" style=${'background-color: ' + (route.style?.color || '#333')}></div>
              <span>${route.val}</span>
              `,
              )}`;
    mapview.popup({ content: popupContent });
  }

  // Remove the popup unless it has been replaced by another popup.
  function clearPopup() {
    popupContent?.isConnected && mapview.popup(null);
  }

  /**
   * `onChange` event for draw interaction geometry.
   * @function onChange
   * @param {event} e
   */
  async function onChange(e) {
    const currentChange = ++changeId;

    // Assign length value for drawing geometry.
    const val = await mapp.utils.convert(
      mapview.metrics.length(e.target),
      plugin.tooltip,
    );

    // The geometry has changed or the interaction has finished.
    if (currentChange !== changeId) return;

    plugin.val = val;
    plugin.popup();
  }
};

mapp.utils.routing ??= {};
mapp.utils.routing.linestring = (route, mapview) => {
  route.waypoints = []; // Array for route waypoints.
  delete route.val; // Delete value on new route.

  let requestId = 0;

  // Invalidate a pending conversion.
  route.abort = () => requestId++;

  // Return condition method for draw interaction.
  return async (e) => {
    const currentRequest = ++requestId;

    // Right click
    if (e.originalEvent.buttons === 2) {
      // Remove last vertex.
      route.waypoints.pop();
    } else {
      // Push waypoint from click into array.
      route.waypoints.push(e.coordinate);
    }

    // Remove existing routeLayer from map.
    route.L && mapview.Map.removeLayer(route.L);

    // Linestring geometry must have at least 2 waypoints to measure length.
    if (route.waypoints.length < 2) {
      delete route.val;
      mapview.popup(null);
      return;
    }

    // Create routeLayer with linestring geometry from polyline coordinates.
    route.L = mapview.geoJSON({
      zIndex: Infinity,
      geometry: {
        type: 'LineString',
        coordinates: route.waypoints,
      },
      dataProjection: '3857',

      // Assign style from route entry.
      Style: new ol.style.Style({
        stroke: new ol.style.Stroke({
          color: '#333',
          opacity: 0.5,
          width: 2,
          ...route.style,
        }),
      }),
    });

    const source = route.L.getSource();

    const features = source.getFeatures();

    const geometry = features[0].getGeometry();

    const val = await mapp.utils.convert(ol.sphere.getLength(geometry), route);

    if (currentRequest !== requestId) return;

    route.val = val;

    route.popup();
  };
};
