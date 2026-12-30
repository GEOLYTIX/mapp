/**
# routing_mapbox
Adds method mapp.utils.routing.mapbox() which returns a drawing condition for routing.

Must be loaded to enable Mapbox routing for measure_distance plugin.

Requires a valid Mapbox apiKey.

"esm.sh" must be anabled as CSP script-src

Defaults:
```json
{
  "provider": "mapbox",
  "access_token": "***",
  "profile": "mapbox/driving",
  "style": {
    "color": "#333",
    "opacity": 0.5,
    "width": 2,
  }
}
```

### 📝 Reviewed by
[@dbauszus-glx](https://github.com/dbauszus-glx) (28/02/2024)

@module routing_here
@author @dbauszus-glx 
*/

import mapboxPolyline from 'https://esm.sh/@mapbox/polyline@1.2.1';

console.log(`routing_mapbox v4.8`);

mapp.utils.routing ??= {};
mapp.utils.routing.mapbox ??= mapboxRouting;

function mapboxRouting(route, mapview) {
  if (!route.access_token) {
    console.warn(`mapp.utils.routing.mapbox() requires an access_token`);
    return;
  }

  route.profile ??= 'mapbox/driving';
  route.waypoints = [];
  delete route.val;

  let requestId = 0;

  route.abort = () => {
    requestId++;
    route.xhr?.abort();
    delete route.xhr;
  };

  return async (e) => {
    // Right click
    if (e.originalEvent.buttons === 2) {
      // Remove last vertex.
      route.waypoints.pop();
    } else {
      // Push waypoint from click into array.
      route.waypoints.push(
        ol.proj.toLonLat(
          [e.coordinate[0], e.coordinate[1]],
          `EPSG:${mapview.srid || '3857'}`,
        ),
      );
    }

    // Abort any pending request and invalidate in-flight callbacks.
    const currentRequest = ++requestId;
    route.xhr?.abort();
    delete route.xhr;

    // The distance of the previous route must not be shown for the new waypoints.
    if (route.val) route.clearPopup?.();
    delete route.val;

    // Remove existing routeLayer from map.
    if (route.L) {
      mapview.Map.removeLayer(route.L);
      delete route.L;
    }

    // Redraw route on each waypoint.
    if (route.waypoints.length < 2) {
      mapview.popup(null);
      return;
    }

    const xhr = new XMLHttpRequest();
    route.xhr = xhr;

    xhr.open(
      'GET',
      `https://api.mapbox.com/directions/v5/${route.profile}/${route.waypoints.map((w) => w.join(',')).join(';')}.json?access_token=${route.access_token}`,
    );

    xhr.onload = async (e) => {
      if (currentRequest !== requestId) return;

      let response;
      try {
        response = JSON.parse(e.target.response);
      } catch {
        console.warn('Unable to parse Mapbox route response.');
        return;
      }

      const mapboxRoute = response?.routes?.[0];

      let geometry;
      try {
        geometry = mapboxPolyline.toGeoJSON(mapboxRoute.geometry);
      } catch {
        // The route has no valid polyline.
      }

      if (
        !(geometry?.coordinates?.length > 1) ||
        !Number.isFinite(mapboxRoute.distance) ||
        (route.duration && !Number.isFinite(mapboxRoute.duration))
      ) {
        console.warn('Unable to process Mapbox route.');
        return;
      }

      // Compute converted route section distance.
      let val = await mapp.utils.convert(mapboxRoute.distance, route);

      if (currentRequest !== requestId) return;

      // Add route duration to display value.
      if (route.duration) {
        // Convert route section duration into route.duration key-value.
        const duration = await mapp.utils.convert(mapboxRoute.duration, {
          units: 'seconds',
          convertTo: route.duration,
        });

        if (currentRequest !== requestId) return;

        val += ` (${duration} ${route.duration})`;
      }

      route.val = val;

      // Redraw mapview popup.
      route.popup();

      // Create routeLayer with linestring geometry from polyline coordinates.
      route.L = mapview.geoJSON({
        zIndex: Infinity,
        geometry: geometry,
        dataProjection: '4326',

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

      return;
    };

    xhr.send();
  };
}
